// Two small AI jobs, never given the whole chat; nothing is stored or logged
// here, and the key stays on the server:
//   slang     candidate words + a few example messages → which are slang, what they mean
//   excerpts  candidate highlights and gossip stretches → which read as one sensible exchange
// The two jobs use different models where possible, because free plans limit
// tokens per minute per model.
//
// Works with any OpenAI-style chat API. Default: Groq's free plan.
//   GROQ_API_KEY   a free key from console.groq.com            (Groq, the default)
//   AI_API_KEY + AI_BASE_URL + AI_MODEL   any other compatible provider
//   OPENAI_API_KEY (+ OPENAI_MODEL)       OpenAI, used only when no other key is set
//   AI_MAX_CHARS   how much sample text to send (free plans limit tokens per minute)
import type { SlangInput } from "@/lib/slang"
import type { VetInput } from "@/lib/vet"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const MAX_BYTES = 200_000
const GROQ = "https://api.groq.com/openai/v1"

function provider() {
  const own = process.env.AI_API_KEY || process.env.GROQ_API_KEY
  if (own) {
    const base = (process.env.AI_BASE_URL || GROQ).replace(/\/+$/, "")
    const groq = base === GROQ
    return { key: own, base, models: process.env.AI_MODEL ? [process.env.AI_MODEL] : groq ? ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"] : ["gpt-4o-mini"], vetModels: process.env.AI_VET_MODEL ? [process.env.AI_VET_MODEL] : process.env.AI_MODEL ? [process.env.AI_MODEL] : groq ? ["openai/gpt-oss-20b", "qwen/qwen3.8-27b", "openai/gpt-oss-120b"] : ["gpt-4o-mini"], budget: Number(process.env.AI_MAX_CHARS) || (groq ? 14_000 : 60_000) }
  }
  const openai = process.env.OPENAI_API_KEY
  if (openai) return { key: openai, base: "https://api.openai.com/v1", models: [process.env.OPENAI_MODEL || "gpt-4o-mini"], vetModels: [process.env.OPENAI_MODEL || "gpt-4o-mini"], budget: Number(process.env.AI_MAX_CHARS) || 60_000 }
  return null
}
/** People are letters: A, B, C… Real names are never sent. */
const letter = (i: unknown) => String.fromCharCode(65 + Math.min(25, Math.max(0, Number(i) || 0)))
const hits = new Map<string, number[]>() // simple per-IP limit (best effort on serverless)

const SYSTEM = `You analyse how two people text each other (WhatsApp, Instagram, Telegram, SMS or similar).
You get candidate words from their chat, how often each person used them, and a few real example messages (each with an id).
Pick the ones that are slang, Pidgin, regional or non-English words, abbreviations, playful misspellings, pet names, catchphrases or inside jokes. Skip ordinary English words and place names unless they are clearly used in a special way.
For each pick, write what it means AS USED IN THIS CHAT in plain English (at most 18 words, warm and a bit playful, no judgement), and choose the 1 or 2 example ids that best show it.
Also write up to 3 short observations about how these two text (style, habits, slang), at most 20 words each, with no numbers.
Use only terms from the list, spelled exactly as given. Never invent examples.
If "Signals" are given (rates per 1,000 texts for the whole chat), also decide what the chat is: "relationship" is 1 or 2 of couple, situationship, friends, besties, family, group ("group" only when people > 2; "besties" for very close friends), and "moods" is 1 or 2 of romantic, funny, unhinged, soft that would suit a recap of it.
Reply with JSON: {"slang":[{"term":"...","meaning":"...","examples":[0]}],"patterns":["..."],"relationship":["..."],"moods":["..."]}. At most 12 slang items, most distinctive first.`

const VET = `You check excerpts from a chat between two people, A and B, before they go into a "Wrapped" recap.
Each excerpt has an id, a label, and lines; the line marked * is the one being highlighted.
Keep an excerpt only if it reads as ONE coherent exchange (replies clearly answer what came before, not some other topic or a photo we can't see) AND it fits its label:
- funny: the other person's laughing reply is reacting to the * line or the joke the * line finishes, and you can see why it's funny from the text
- romantic: the * line is genuinely sweet or affectionate
- unhinged: playful shouting or chaotic energy, not codes, links or plain information
- amebo: A and B are clearly gossiping about one specific other person or group (not each other) and most lines are on that topic; drop excerpts that jump between topics
For each kept amebo excerpt, say who it is about in 2 to 5 words, as they'd say it ("the HR boss", "her office mates"). Never just a pronoun like "her" or "him"; use a first name only if the chat does.
Judge EVERY excerpt. Reply with JSON: {"items":[{"id":"...","coherent":true,"fits":true,"score":0,"about":""}]} where score is 0 to 10 for how good it would be in the recap, and "about" is only for amebo.`

async function ask(ai: NonNullable<ReturnType<typeof provider>>, models: string[], system: string, user: string) {
  // Models get retired; try the next one when a model is gone.
  let last = ""
  for (const model of models) {
    try {
      const reasoning = /gpt-oss|qwen3|deepseek-r|o\d/i.test(model)
      const res = await fetch(`${ai.base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ai.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: reasoning ? 4000 : 1500,
          ...(reasoning && ai.base.includes("groq.com") ? { reasoning_effort: "low" } : { temperature: 0.3 }),
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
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

export async function POST(request: Request) {
  const ai = provider()
  if (!ai) return Response.json({ error: "AI analysis isn’t set up on this server." }, { status: 503 })
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 404 })

  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim()
  const now = Date.now(), recent = (hits.get(ip) ?? []).filter(t => now - t < 3600_000)
  if (recent.length >= 24) return Response.json({ error: "Too many tries. Please wait a bit." }, { status: 429 })
  hits.set(ip, [...recent, now])

  const body = await request.text()
  if (body.length > MAX_BYTES) return Response.json({ error: "Too much to analyse." }, { status: 413 })
  let input: SlangInput & Partial<VetInput>
  try { input = JSON.parse(body) } catch { return Response.json({ error: "Bad request." }, { status: 400 }) }
  if (Array.isArray(input?.excerpts)) {
    // Anonymised excerpts, labelled; cut to the budget, best candidates first.
    const parts: string[] = []
    let used = 0
    for (const e of input.excerpts.slice(0, 40)) {
      const block = `[${String(e.id).slice(0, 30)}] ${String(e.kind).slice(0, 10)}\n` + (Array.isArray(e.lines) ? e.lines : []).slice(0, 8)
        .map(l => `${l.key ? "*" : " "} ${letter(l.who)}: ${String(l.text).replace(/\s+/g, " ").slice(0, 160)}`).join("\n")
      if (used + block.length > ai.budget) break
      parts.push(block); used += block.length + 2
    }
    return ask(ai, ai.vetModels, VET, parts.join("\n\n"))
  }
  if (!Array.isArray(input?.candidates) || !Array.isArray(input?.names)) return Response.json({ error: "Bad request." }, { status: 400 })

  // Compact, anonymised prompt: people are "A" and "B", times are dropped.
  // Candidates come most-used first; we add them until the provider's budget is used.
  const small = ai.budget < 30_000
  const lines: string[] = []
  let used = 0
  for (const c of input.candidates.slice(0, 200)) {
    const line = `${String(c.term).slice(0, 40)} | ${(Array.isArray(c.n) ? c.n : []).slice(0, 26).map((x, i) => `${letter(i)}:${x}`).join(" ")}\n` +
      (c.examples ?? []).slice(0, small ? 2 : 3).map(e => `  [${e.id}] ${letter(e.who)}: ${String(e.text).replace(/\s+/g, " ").slice(0, small ? 110 : 160)}`).join("\n")
    if (used + line.length > ai.budget) break
    lines.push(line); used += line.length + 1
  }
  const people = Math.max(2, Math.min(26, Array.isArray(input.names) ? input.names.length : 2))
  const sig = input.signals && typeof input.signals === "object" ? Object.entries(input.signals).filter(([, v]) => typeof v === "number").slice(0, 20).map(([k, v]) => `${k}: ${v}`).join(", ") : ""
  const user = `${people > 2 ? `A group chat of ${people} people, A to ${letter(people - 1)}.` : "Two people, A and B."}${sig ? `\nSignals: ${sig}` : ""}\nCandidates (term | uses by each person, then examples):\n\n${lines.join("\n")}`

  return ask(ai, ai.models, SYSTEM, user)
}
