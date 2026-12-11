// Saves an already-encrypted Wrapped and returns its short name.
// The key is never sent here: it stays in the link's #fragment.
import { newSlug, saveSealed, SEALED } from "@/lib/links"

const MAX = 1_500_000
const hits = new Map<string, number[]>() // simple per-IP limit (best effort on serverless)

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim()
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter(t => now - t < 3_600_000)
  if (recent.length >= 40) return Response.json({ error: "Too many links in an hour. Try again later." }, { status: 429 })
  hits.set(ip, [...recent, now])

  const raw = await req.text()
  if (raw.length > MAX) return Response.json({ error: "This Wrapped is too big for a short link." }, { status: 413 })
  let body: { name?: unknown; sealed?: unknown }
  try { body = JSON.parse(raw) } catch { return Response.json({ error: "Bad request." }, { status: 400 }) }
  const sealed = typeof body.sealed === "string" ? body.sealed : ""
  if (!SEALED.test(sealed)) return Response.json({ error: "Bad request." }, { status: 400 })
  const name = typeof body.name === "string" ? body.name.slice(0, 80) : ""
  for (let i = 0; i < 3; i++) {
    const slug = newSlug(name)
    try { const expiresAt = await saveSealed(slug, sealed); return Response.json({ slug, expiresAt }, { headers: { "Cache-Control": "no-store" } }) }
    catch (e) { if (i === 2 || !(e instanceof Error) || !/EEXIST|409|exists/i.test(e.message)) return Response.json({ error: e instanceof Error ? e.message : "Couldn’t save the link." }, { status: 500 }) }
  }
  return Response.json({ error: "Couldn’t save the link." }, { status: 500 })
}
