// Second opinion on excerpts. Rules pick candidate highlights and gossip
// stretches; an AI reads them (as "A" and "B") and says which ones read as one
// sensible exchange. The AI may add a short lead-in, but never changes a quote.
import type { Highlight, Recap } from "./generic.ts"

export type VetKind = Highlight["kind"] | "amebo" | "running"
/** hint: extra facts for the reviewer, e.g. how often a running joke appears. */
export type VetExcerpt = { id: string; kind: VetKind; hint?: string; lines: { who: number; text: string; key: boolean }[] }
export type VetInput = { excerpts: VetExcerpt[] }
export type VetAnswer = { items?: unknown }

export function vetInput(spare: Highlight[], recap: Recap): VetInput {
  const cut = (lines: { who: number; text: string; key: boolean }[]) => lines.map(l => ({ who: l.who, text: l.text.slice(0, 360), key: l.key }))
  const originals = recap.sections.includes("highlights") ? recap.highlights : []
  const ids = new Set(originals.map(h => h.id))
  const extras = originals.length ? spare.filter(h => !ids.has(h.id)) : []
  return {
    excerpts: [
      ...originals.map(h => ({ id: h.id, kind: h.kind, lines: cut(h.lines) })),
      ...(recap.amebo?.excerpts ?? []).map(e => ({ id: e.id, kind: "amebo" as const, lines: cut(e.lines) })),
      ...(recap.running ?? []).map(r => ({
        id: r.id, kind: "running" as const,
        hint: `${r.kind === "phrase" ? "phrase" : r.kind === "ritual" ? "opener" : "call-and-response"} ${JSON.stringify(r.text.slice(0, 60))}${r.reply ? ` → ${JSON.stringify(r.reply.slice(0, 60))}` : ""}, on ${r.days} days from ${r.firstDay} to ${r.lastDay}, used by ${r.by.filter(x => x > 0).length} people, ${r.n} times${r.forms ? ` in ${r.forms} different messages` : ""}${r.laughed !== undefined ? `, laughed at after ${r.laughed}` : ""}`,
        lines: cut(r.examples.flatMap(e => e.lines).slice(0, 10)),
      })),
      ...extras.map(h => ({ id: h.id, kind: h.kind, lines: cut(h.lines) })),
    ],
  }
}

/**
 * Keep local picks when the provider skips them. Replacements need an explicit
 * approval and must fit alongside the other excerpts already in the recap.
 */
/** Each excerpt's AI score (0–10) and whether it was turned down. For swapping in replacements later. */
export function verdicts(input: VetInput, answer: VetAnswer): Map<string, { score: number; rejected: boolean }> {
  const ids = new Set(input.excerpts.map(e => e.id))
  const out = new Map<string, { score: number; rejected: boolean }>()
  for (const x of Array.isArray(answer.items) ? answer.items : []) {
    if (!x || typeof x !== "object" || !ids.has((x as { id?: unknown }).id as string)) continue
    const v = x as Record<string, unknown>
    const score = typeof v.score === "number" && v.score >= 0 && v.score <= 10 ? v.score : 5
    out.set(v.id as string, { score, rejected: v.coherent === false || v.fits === false || score < 4 })
  }
  return out
}

/** Spare candidates a maker can swap in, best first: never ones the AI turned down, never already shown. */
export function swapPool(spare: Highlight[], shown: Highlight[], seen: Map<string, { score: number; rejected: boolean }>): Highlight[] {
  const ids = new Set(shown.map(h => h.id))
  const lines = new Set(shown.flatMap(h => h.lines.map(l => `${l.at}|${l.who}`)))
  return spare.filter(h => !ids.has(h.id) && !seen.get(h.id)?.rejected && !h.lines.some(l => lines.has(`${l.at}|${l.who}`)))
    .sort((a, b) => (seen.get(b.id)?.score ?? 5) - (seen.get(a.id)?.score ?? 5))
}

export function applyVetting(recap: Recap, spare: Highlight[], input: VetInput, answer: VetAnswer): Recap {
  const ids = new Set(input.excerpts.map(e => e.id))
  const items = Array.isArray(answer.items) ? answer.items.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string" && ids.has((x as { id: string }).id)) : []
  if (!items.length) return recap // no usable answer: leave the rules' picks alone
  const verdict = new Map(items.map(x => [x.id as string, x]))
  const score = (id: string) => {
    const value = verdict.get(id)?.score
    return typeof value === "number" && value >= 0 && value <= 10 ? value : 5
  }
  const rejected = (id: string) => { const x = verdict.get(id); return !!x && (x.coherent === false || x.fits === false || score(id) < 4) }
  const approved = (id: string) => verdict.get(id)?.coherent === true && verdict.get(id)?.fits === true && !rejected(id)
  const highlights = recap.highlights.filter(h => !rejected(h.id))
  const key = (l: Highlight["lines"][number]) => JSON.stringify([l.at, l.who, l.text])
  const shown = new Set(highlights.flatMap(h => h.lines.map(key)))
  const originalIds = new Set(recap.highlights.map(h => h.id))
  const replacements = spare.filter(h => !originalIds.has(h.id) && approved(h.id)).sort((a, b) => score(b.id) - score(a.id))
  for (const dropped of recap.highlights.filter(h => rejected(h.id))) {
    const replacement = replacements.find(h => h.kind === dropped.kind && h.lines.every(l => !shown.has(key(l))))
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
      return { ...r, label: label(r.id), ...(note ? { note } : {}), score: verdict.has(r.id) ? score(r.id) : 5 }
    })
    .sort((a, b) => b.score - a.score)
  return { ...recap, ...(running ? { running } : {}), highlights: highlights.map(h => {
    const context = verdict.get(h.id)?.context
    if (!approved(h.id) || typeof context !== "string" || context.length > 125) return h
    const note = context.replace(/\s+/g, " ").trim()
    return note ? { ...h, note } : h
  }), ...(amebo ? { amebo } : {}) }
}
