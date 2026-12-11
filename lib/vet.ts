// Second opinion on excerpts. Rules pick candidate highlights and gossip
// stretches; an AI reads them (as "A" and "B") and says which ones read as one
// sensible exchange. Answers can only keep or drop real excerpts: the AI never
// writes or changes a quote. The "about" label for gossip is the only AI text.
import type { Highlight, Recap } from "./generic.ts"

export type VetKind = "funny" | "romantic" | "unhinged" | "amebo"
export type VetExcerpt = { id: string; kind: VetKind; lines: { who: number; text: string; key: boolean }[] }
export type VetInput = { excerpts: VetExcerpt[] }
export type VetAnswer = { items?: unknown }

const VETTED = new Set<Highlight["kind"]>(["funny", "romantic", "unhinged"])

export function vetInput(spare: Highlight[], recap: Recap): VetInput {
  const cut = (lines: { who: number; text: string; key: boolean }[]) => lines.map(l => ({ who: l.who, text: l.text.slice(0, 200), key: l.key }))
  return {
    excerpts: [
      ...spare.filter(h => VETTED.has(h.kind)).map(h => ({ id: h.id, kind: h.kind as VetKind, lines: cut(h.lines) })),
      ...(recap.amebo?.excerpts ?? []).map(e => ({ id: e.id, kind: "amebo" as const, lines: cut(e.lines) })),
    ],
  }
}

/**
 * The AI is a veto, not the picker: an excerpt it clearly calls incoherent or
 * off-label is dropped; the rest keep their place, best-scored first. Excerpts
 * it skipped stay in. Never more per kind than the rules would have shown.
 */
export function applyVetting(recap: Recap, spare: Highlight[], input: VetInput, answer: VetAnswer): Recap {
  const ids = new Set(input.excerpts.map(e => e.id))
  const items = Array.isArray(answer.items) ? answer.items.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string" && ids.has((x as { id: string }).id)) : []
  if (!items.length) return recap // no usable answer: leave the rules' picks alone
  const verdict = new Map(items.map(x => [x.id as string, x]))
  const rejected = (id: string) => { const x = verdict.get(id); return !!x && (x.coherent === false || x.fits === false || Number(x.score ?? 10) < 4) }
  const score = (id: string) => Number(verdict.get(id)?.score ?? 5)
  const rules = new Map(input.excerpts.map((e, i) => [e.id, i]))
  const best = <T extends { id: string }>(xs: T[]) => xs.filter(x => !rejected(x.id)).sort((x, y) => score(y.id) - score(x.id) || rules.get(x.id)! - rules.get(y.id)!)
  const highlights = [...recap.highlights.filter(h => !VETTED.has(h.kind))]
  for (const kind of VETTED) highlights.push(...best(spare.filter(h => h.kind === kind)).slice(0, recap.highlights.filter(h => h.kind === kind).length))
  highlights.sort((a, b) => a.lines[0].at - b.lines[0].at)
  const about = Object.fromEntries(items.map(x => [x.id as string, x.about]))
  const label = (id: string) => { const v = about[id]; return typeof v === "string" && v.trim() && v.length <= 40 && !/^(?:the )?(?:her|him|he|she|them|they|someone|somebody|people)$/i.test(v.trim()) ? v.trim().replace(/[.!]+$/, "") : undefined }
  const amebo = recap.amebo && {
    ...recap.amebo,
    excerpts: best(recap.amebo.excerpts).slice(0, 3).map(e => ({ ...e, about: label(e.id) })),
  }
  return { ...recap, highlights, ...(amebo ? { amebo } : {}) }
}
