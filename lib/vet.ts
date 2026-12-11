// Second opinion on excerpts. Rules pick candidate highlights and gossip
// stretches; an AI reads them (as "A" and "B") and says which ones read as one
// sensible exchange. The AI may add a short lead-in, but never changes a quote.
import type { Highlight, Recap } from "./generic.ts"
import type { Running } from "./recurring.ts"

export type VetKind = Highlight["kind"] | "amebo" | "running"
/** hint: extra facts for the reviewer, e.g. how often a running joke appears. */
export type VetExcerpt = { id: string; kind: VetKind; hint?: string; lines: { who: number; text: string; key: boolean; day?: string }[] }
export type VetInput = { excerpts: VetExcerpt[] }
export type VetAnswer = { items?: unknown }

export function vetInput(spare: Highlight[], recap: Recap, detected = recap.running ?? []): VetInput {
  const cut = (lines: VetExcerpt["lines"]) => lines.map(({ who, text, key, day }) => ({ who, text: text.slice(0, 360), key, ...(day ? { day } : {}) }))
  const originals = recap.sections.includes("highlights") ? recap.highlights : []
  const ids = new Set(originals.map(h => h.id))
  const extras = originals.length ? spare.filter(h => !ids.has(h.id)) : []
  const ranked = new Map<string, Running>()
  const available = new Map(detected.map(p => [`pattern-${p.id}`, p]))
  const addPatterns = (highlights: Highlight[]) => {
    for (const h of highlights) {
      const p = available.get(h.id)
      if (p) ranked.set(p.id, p)
    }
  }
  addPatterns(originals)
  for (const p of recap.running ?? []) ranked.set(p.id, p)
  addPatterns(extras)
  return {
    excerpts: [
      ...[...ranked.values()].map(r => ({
        id: r.id, kind: "running" as const,
        hint: `${r.kind === "phrase" ? "phrase" : r.kind === "ritual" ? "opener" : "call-and-response"} ${JSON.stringify(r.text.slice(0, 60))}${r.reply ? ` → ${JSON.stringify(r.reply.slice(0, 60))}` : ""}, on ${r.days} days from ${r.firstDay} to ${r.lastDay}, used by ${r.by.filter(x => x > 0).length} people, ${r.n} times${r.forms ? ` in ${r.forms} different messages` : ""}${r.laughed !== undefined ? `, laughed at after ${r.laughed}` : ""}`,
        lines: cut(r.examples.slice(0, 2).flatMap(e => e.lines.map(l => ({ ...l, day: e.day })))),
      })),
      ...originals.filter(h => h.kind !== "pattern").map(h => ({ id: h.id, kind: h.kind, lines: cut(h.lines) })),
      ...(recap.amebo?.excerpts ?? []).map(e => ({ id: e.id, kind: "amebo" as const, lines: cut(e.lines) })),
      ...extras.filter(h => h.kind !== "pattern").map(h => ({ id: h.id, kind: h.kind, lines: cut(h.lines) })),
    ],
  }
}

/**
 * Keep local picks when the provider skips them. Replacements need an explicit
 * approval and must fit alongside the other excerpts already in the recap.
 */
/** Each excerpt's AI score (0–10) and whether it was turned down. For swapping in replacements later. */
export function verdicts(input: VetInput, answer: VetAnswer): Map<string, { score: number; rejected: boolean }> {
  const excerpts = new Map(input.excerpts.map(e => [e.id, e]))
  const out = new Map<string, { score: number; rejected: boolean }>()
  for (const x of Array.isArray(answer.items) ? answer.items : []) {
    if (!x || typeof x !== "object") continue
    const v = x as Record<string, unknown>
    const excerpt = excerpts.get(v.id as string)
    if (!excerpt) continue
    const rawScore = typeof v.score === "number" && v.score >= 0 && v.score <= 10 ? v.score : 5
    const rejected = v.coherent === false || v.fits === false || rawScore < 4
    const score = hasEvidence(excerpt, v.evidence) ? rawScore : 5
    const decision = { score, rejected }
    out.set(excerpt.id, decision)
    if (excerpt.kind === "running") out.set(`pattern-${excerpt.id}`, decision)
  }
  return out
}

function hasEvidence(excerpt: VetExcerpt | undefined, evidence: unknown) {
  if (!excerpt || excerpt.kind !== "running") return true
  if (!Array.isArray(evidence)) return false
  const days = new Set<string>()
  for (const n of evidence) {
    if (!Number.isInteger(n)) continue
    const line = excerpt.lines[n - 1]
    if (line?.key && line.day) days.add(line.day)
  }
  return days.size >= 2
}

/** Spare candidates a maker can swap in, best first: never ones the AI turned down, never already shown. */
export function swapPool(spare: Highlight[], shown: Highlight[], seen: Map<string, { score: number; rejected: boolean }>): Highlight[] {
  const ids = new Set(shown.map(h => h.id))
  const lines = new Set(shown.flatMap(h => h.lines.map(l => `${l.at}|${l.who}`)))
  return spare.filter(h => !ids.has(h.id) && !seen.get(h.id)?.rejected && !h.lines.some(l => lines.has(`${l.at}|${l.who}`)))
    .sort((a, b) => (seen.get(b.id)?.score ?? 5) - (seen.get(a.id)?.score ?? 5))
}

export function applyVetting(recap: Recap, spare: Highlight[], input: VetInput, answer: VetAnswer): Recap {
  const excerpts = new Map(input.excerpts.map(e => [e.id, e]))
  const ids = new Set(excerpts.keys())
  const items = Array.isArray(answer.items) ? answer.items.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string" && ids.has((x as { id: string }).id)) : []
  if (!items.length) return recap // no usable answer: leave the rules' picks alone
  const verdict = new Map(items.map(x => [x.id as string, x]))
  const source = (id: string) => id.replace(/^pattern-/, "")
  const rawScore = (id: string) => {
    const value = verdict.get(source(id))?.score
    return typeof value === "number" && value >= 0 && value <= 10 ? value : 5
  }
  const rejected = (id: string) => { const x = verdict.get(source(id)); return !!x && (x.coherent === false || x.fits === false || rawScore(id) < 4) }
  const supported = (id: string) => hasEvidence(excerpts.get(source(id)), verdict.get(source(id))?.evidence)
  const score = (id: string) => supported(id) ? rawScore(id) : 5
  const approved = (id: string) => verdict.get(source(id))?.coherent === true && verdict.get(source(id))?.fits === true && !rejected(id) && supported(id)
  const highlights = recap.highlights.filter(h => !rejected(h.id))
  const key = (l: Highlight["lines"][number]) => JSON.stringify([l.at, l.who, l.text])
  const shown = new Set(highlights.flatMap(h => h.lines.map(key)))
  const originalIds = new Set(recap.highlights.map(h => h.id))
  const replacements = spare.filter(h => !originalIds.has(h.id) && approved(h.id)).sort((a, b) => score(b.id) - score(a.id))
  for (const dropped of recap.highlights.filter(h => rejected(h.id))) {
    const eligible = replacements.filter(h => h.lines.every(l => !shown.has(key(l))))
    const replacement = eligible.find(h => h.kind === dropped.kind) ?? eligible[0]
    if (!replacement) continue
    highlights.push(replacement)
    replacement.lines.forEach(l => shown.add(key(l)))
  }
  for (let i = 0; i < highlights.length; i++) {
    const original = highlights[i]
    if (!originalIds.has(original.id) || !approved(original.id)) continue
    original.lines.forEach(l => shown.delete(key(l)))
    const better = replacements.find(h => h.kind === original.kind && score(h.id) >= score(original.id) + 2 && h.lines.every(l => !shown.has(key(l))))
    highlights[i] = better ?? original
    highlights[i].lines.forEach(l => shown.add(key(l)))
  }
  highlights.sort((a, b) => a.lines[0].at - b.lines[0].at)
  const about = Object.fromEntries(items.map(x => [x.id as string, x.about]))
  const label = (id: string) => { const v = about[id]; return typeof v === "string" && v.trim() && v.length <= 40 && !/^(?:the )?(?:her|him|he|she|them|they|someone|somebody|people)$/i.test(v.trim()) ? v.trim().replace(/[.!]+$/, "") : undefined }
  const amebo = recap.amebo && {
    ...recap.amebo,
    excerpts: recap.amebo.excerpts.filter(e => !rejected(e.id)).sort((a, b) => score(b.id) - score(a.id)).slice(0, 3).map(e => ({ ...e, about: label(e.id) })),
  }
  // Running jokes: drop the ones the AI says are ordinary wording; name the rest, best first.
  const running = recap.running && recap.running.filter(r => !rejected(r.id))
    .map(r => {
      const context = verdict.get(r.id)?.context
      const note = approved(r.id) && typeof context === "string" && context.length <= 125 ? context.replace(/\s+/g, " ").trim() : ""
      return { ...r, label: approved(r.id) ? label(r.id) : undefined, ...(note ? { note } : {}), score: score(r.id) }
    })
    .sort((a, b) => b.score - a.score)
  return { ...recap, ...(running ? { running } : {}), highlights, ...(amebo ? { amebo } : {}) }
}
