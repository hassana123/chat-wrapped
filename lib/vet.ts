// Second opinion on excerpts. Rules pick candidate highlights and gossip
// stretches; an AI reads them (as "A" and "B") and says which ones read as one
// sensible exchange. The AI may add a short lead-in, but never changes a quote.
import type { Highlight, Recap } from "./generic.ts"

export type VetKind = Highlight["kind"] | "amebo"
export type VetExcerpt = { id: string; kind: VetKind; lines: { who: number; text: string; key: boolean }[] }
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
      ...extras.map(h => ({ id: h.id, kind: h.kind, lines: cut(h.lines) })),
    ],
  }
}

/**
 * Keep local picks when the provider skips them. Replacements need an explicit
 * approval and must fit alongside the other excerpts already in the recap.
 */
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
  return { ...recap, highlights: highlights.map(h => {
    const context = verdict.get(h.id)?.context
    if (!approved(h.id) || typeof context !== "string" || context.length > 125) return h
    const note = context.replace(/\s+/g, " ").trim()
    return note ? { ...h, note } : h
  }), ...(amebo ? { amebo } : {}) }
}
