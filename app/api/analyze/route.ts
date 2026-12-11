// Explains a chat's slang with an AI model. Receives only slang candidates
// (frequent words + a few example messages), never the whole chat; nothing is
// stored or logged here. The key stays on the server.
//
// Works with any OpenAI-style chat API. Default: Groq's free plan.
//   GROQ_API_KEY   a free key from console.groq.com            (Groq, the default)
//   AI_API_KEY + AI_BASE_URL + AI_MODEL   any other compatible provider
//   OPENAI_API_KEY (+ OPENAI_MODEL)       OpenAI, used only when no other key is set
//   AI_MAX_CHARS   how much sample text to send (free plans limit tokens per minute)
import type { SlangInput } from "@/lib/slang"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const MAX_BYTES = 200_000
const GROQ = "https://api.groq.com/openai/v1"

function provider() {
  const own = process.env.AI_API_KEY || process.env.GROQ_API_KEY
  if (own) {
    const base = (process.env.AI_BASE_URL || GROQ).replace(/\/+$/, "")
    const groq = base === GROQ
    return { key: own, base, models: process.env.AI_MODEL ? [process.env.AI_MODEL] : groq ? ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"] : ["gpt-4o-mini"], budget: Number(process.env.AI_MAX_CHARS) || (groq ? 14_000 : 60_000) }
  }
  const openai = process.env.OPENAI_API_KEY
  if (openai) return { key: openai, base: "https://api.openai.com/v1", models: [process.env.OPENAI_MODEL || "gpt-4o-mini"], budget: Number(process.env.AI_MAX_CHARS) || 60_000 }
  return null
}
const hits = new Map<string, number[]>() // simple per-IP limit (best effort on serverless)

const SYSTEM = `You analyse how two people text each other (WhatsApp, Instagram, Telegram, SMS or similar).
You get candidate words from their chat, how often each person used them, and a few real example messages (each with an id).
Pick the ones that are slang, Pidgin, regional or non-English words, abbreviations, playful misspellings, pet names, catchphrases or inside jokes. Skip ordinary English words and place names unless they are clearly used in a special way.
For each pick, write what it means AS USED IN THIS CHAT in plain English (at most 18 words, warm and a bit playful, no judgement), and choose the 1 or 2 example ids that best show it.
Also write up to 3 short observations about how these two text (style, habits, slang), at most 20 words each, with no numbers.
Use only terms from the list, spelled exactly as given. Never invent examples.
Reply with JSON: {"slang":[{"term":"...","meaning":"...","examples":[0]}],"patterns":["..."]}. At most 12 slang items, most distinctive first.`

export async function POST(request: Request) {
  const ai = provider()
  if (!ai) return Response.json({ error: "AI analysis isn’t set up on this server." }, { status: 503 })
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 404 })

  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim()
  const now = Date.now(), recent = (hits.get(ip) ?? []).filter(t => now - t < 3600_000)
  if (recent.length >= 12) return Response.json({ error: "Too many tries. Please wait a bit." }, { status: 429 })
  hits.set(ip, [...recent, now])

  const body = await request.text()
  if (body.length > MAX_BYTES) return Response.json({ error: "Too much to analyse." }, { status: 413 })
  let input: SlangInput
  try { input = JSON.parse(body) } catch { return Response.json({ error: "Bad request." }, { status: 400 }) }
  if (!Array.isArray(input?.candidates) || !Array.isArray(input?.names)) return Response.json({ error: "Bad request." }, { status: 400 })

  // Compact, anonymised prompt: people are "A" and "B", times are dropped.
  // Candidates come most-used first; we add them until the provider's budget is used.
  const small = ai.budget < 30_000
  const lines: string[] = []
  let used = 0
  for (const c of input.candidates.slice(0, 200)) {
    const line = `${String(c.term).slice(0, 40)} | A:${c.n?.[0] ?? 0} B:${c.n?.[1] ?? 0}\n` +
      (c.examples ?? []).slice(0, small ? 2 : 3).map(e => `  [${e.id}] ${e.who === 0 ? "A" : "B"}: ${String(e.text).replace(/\s+/g, " ").slice(0, small ? 110 : 160)}`).join("\n")
    if (used + line.length > ai.budget) break
    lines.push(line); used += line.length + 1
  }
  const user = `Relationship context: two people, A and B.\nCandidates (term | uses by A and B, then examples):\n\n${lines.join("\n")}`

  // Models get retired; try the next one when a model is gone.
  let last = ""
  for (const model of ai.models) {
    try {
      const reasoning = /gpt-oss|qwen3|deepseek-r|o\d/i.test(model)
      const res = await fetch(`${ai.base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ai.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: reasoning ? 4000 : 1500,
          ...(reasoning && ai.base.includes("groq.com") ? { reasoning_effort: "low" } : { temperature: 0.4 }),
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(50_000),
      })
      if (!res.ok) {
        const code = (await res.json().catch(() => null))?.error?.code
        if (res.status === 404 || code === "model_not_found" || code === "model_decommissioned") { last = "The AI model isn’t available any more."; continue }
        const error = code === "insufficient_quota" || code === "credit_balance_exhausted" ? "The AI account is out of credit."
          : res.status === 429 || code === "rate_limit_exceeded" ? "The free AI is busy right now. Try again in a minute."
          : res.status === 413 ? "The sample was too big for the AI. Try again later."
          : res.status === 401 ? "The AI key isn’t valid."
          : `The AI service answered ${res.status}.`
        return Response.json({ error }, { status: 502 })
      }
      const data = await res.json().catch(() => null)
      let answer: unknown = null
      try { answer = JSON.parse(data?.choices?.[0]?.message?.content ?? "") } catch { /* unreadable */ }
      if (answer && typeof answer === "object") return Response.json(answer, { headers: { "Cache-Control": "no-store" } })
      last = "The AI gave an answer we couldn’t read." // e.g. cut off; try the next model
    } catch (e) {
      const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
      return Response.json({ error: timeout ? "The AI service didn’t answer in time." : "The AI service couldn’t be reached." }, { status: 504 })
    }
  }
  return Response.json({ error: last || "No AI model is set up." }, { status: 502 })
}
