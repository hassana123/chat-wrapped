// Slang: the chat picks candidates and real example messages; an AI explains
// which ones are slang and what they mean; then every answer is checked back
// against the candidates, so terms, counts and quotes are always real.
// Only these candidates and examples (never the whole chat) are sent for analysis.
import type { Msg } from "./whatsapp.ts"

export type Two = number[]
export type SlangUse = { who: number; text: string; at: number }
/** who: the person who owns the word (75%+ of uses), or -1 when it's shared. */
export type Slang = { term: string; meaning: string; who: number; n: Two; uses: SlangUse[] }
export type SlangCandidate = { term: string; n: Two; examples: (SlangUse & { id: number })[] }
export type SlangInput = { names: string[]; candidates: SlangCandidate[]; signals?: Record<string, number> }
export type SlangAnswer = { slang?: { term?: unknown; meaning?: unknown; examples?: unknown }[]; patterns?: unknown }
export type SlangResult = { slang: Slang[]; patterns: string[] }

// Plain English function words. Pidgin and slang (abi, sha, na, o, omo…) are deliberately NOT here.
const COMMON = new Set((["the a an and or but if so to of in on at for with from by is are was were be been being am i you he she it we they me him her us them my your his its our their this that these those what which who whom when where why how not no yes do does did done have has had will would can could should shall may might must ",
  "dont don't im i'm it's its isn't isnt wasn't aren't can't cant won't wont didn't didnt doesn't doesnt haven't hasn't i've ive i'll ill i'd you're youre you've you'll he's she's we're they're that's thats there's what's whats let's ",
  "just like get got go going gone went come came make made take took give gave say said tell told know knew think thought want need see saw look feel felt find keep put let work call try use mean ",
  "all any some more most very too also then than there here out up down off over again now still even only much many such own same other another each every both few ",
  "one two three first last next new old good great right well back time day today tomorrow yesterday night morning week thing things way something nothing anything everything someone people man ",
  "really actually because about after before while until into through around why okay ok yeah yes no not oh hey hi hello thanks thank please sorry sure maybe ", "as can an by him his had their does being could which since always never already probably better before start use eat buy watch sleep home work nice doing trying person money food life hope same bad call name feel talk sent send wait ready late early long little big small free fine real true"].join("").split(" ")))

const squeeze = (t: string) => t.replace(/(\p{L})\1{2,}/gu, "$1$1") // "omooo" → "omoo"

/** Up to `max` frequent, non-ordinary words, each with a few real messages that use them. */
export function slangCandidates(ms: Msg[], names: string[], max = 180): SlangInput {
  const people = Math.max(names.length, ...ms.map(m => m.who + 1))
  const total = (c: Two) => c.reduce((a, b) => a + b, 0)
  const skip = new Set(names.flatMap(n => n.toLowerCase().split(/\s+/)))
  const re = /\p{L}[\p{L}']*/gu
  const count = new Map<string, Two>()
  const tokens = ms.map(m => [...new Set((m.text.replace(/https?:\/\/\S+|www\.\S+/g, " ").toLowerCase().replace(/’/g, "'").match(re) ?? []).map(squeeze))])
  tokens.forEach((ts, i) => {
    for (const t of ts) {
      if (t.length < 2 && t !== "o") continue
      if (COMMON.has(t) || skip.has(t)) continue
      const c = count.get(t) ?? Array(people).fill(0); c[ms[i].who]++; count.set(t, c)
    }
  })
  const top = [...count].filter(([, c]) => total(c) >= 6).sort((a, b) => total(b[1]) - total(a[1])).slice(0, max)
  const want = new Map(top.map(([t]) => [t, [] as number[]]))
  tokens.forEach((ts, i) => {
    const len = ms[i].text.length
    if (len < 8 || len > 160) return
    for (const t of ts) want.get(t)?.push(i)
  })
  return {
    names,
    candidates: top.map(([term, n]) => {
      const idx = want.get(term)!
      // Three examples spread across the chat, from both people where possible.
      const picks = new Set<number>()
      for (const f of [0, 0.5, 1]) if (idx.length) picks.add(idx[Math.min(idx.length - 1, Math.floor(f * (idx.length - 1)))])
      const other = idx.find(i => ![...picks].some(p => ms[p].who === ms[i].who))
      if (other !== undefined && picks.size >= 3) { picks.delete([...picks][1]); picks.add(other) }
      return { term, n, examples: [...picks].sort((a, b) => a - b).map((i, id) => ({ id, who: ms[i].who, text: ms[i].text, at: ms[i].at })) }
    }),
  }
}

/** Keeps only answers that match a candidate, with real examples; counts come from the chat, not the AI. */
export function applySlang(input: SlangInput, answer: SlangAnswer, max = 8): SlangResult {
  const byTerm = new Map(input.candidates.map(c => [c.term, c]))
  const seen = new Set<string>()
  const slang: Slang[] = []
  for (const a of Array.isArray(answer.slang) ? answer.slang : []) {
    const term = typeof a.term === "string" ? squeeze(a.term.toLowerCase().trim()) : ""
    const c = byTerm.get(term)
    const meaning = typeof a.meaning === "string" ? a.meaning.trim().slice(0, 140) : ""
    if (!c || !meaning || seen.has(term)) continue
    const ids = Array.isArray(a.examples) ? a.examples.filter((x): x is number => typeof x === "number") : []
    const uses = c.examples.filter(e => ids.includes(e.id)).map(({ who, text, at }) => ({ who, text, at }))
    if (!uses.length) uses.push(...c.examples.slice(0, 1).map(({ who, text, at }) => ({ who, text, at })))
    if (!uses.length) continue // no real message to show it in, so it stays out
    const all = c.n.reduce((p, q) => p + q, 0)
    const who = c.n.findIndex(x => x >= all * 0.75)
    seen.add(term)
    slang.push({ term, meaning, who, n: c.n, uses: uses.slice(0, 2) })
  }
  slang.sort((a, b) => b.n.reduce((p, q) => p + q, 0) - a.n.reduce((p, q) => p + q, 0))
  // Observations are words only: anything with a number is dropped, since counts must come from the chat.
  const patterns = (Array.isArray(answer.patterns) ? answer.patterns : [])
    .filter((p): p is string => typeof p === "string" && !!p.trim() && !/\d/.test(p)).map(p => p.trim().slice(0, 160)).slice(0, 3)
  return { slang: slang.slice(0, max), patterns }
}

/**
 * The part of a real message around a slang word, for showing it in use:
 * about eight words either side, cut at sentence edges. Matching is loose on
 * repeated letters ("eyya" finds "Eyyaaa"). Returns null if the word isn't there.
 */
export function phrase(text: string, term: string, span = 8): { lead: boolean; pre: string; word: string; post: string; trail: boolean } | null {
  const pattern = [...term.toLowerCase()].map(c => /\p{L}/u.test(c) ? `${c}+` : c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("")
  const m = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").exec(text.replace(/\s+/g, " ").trim())
  if (!m) return null
  const flat = m.input
  const before = flat.slice(0, m.index).split(" "), after = flat.slice(m.index + m[0].length).split(" ")
  let pre = before.slice(-(span + 1)).join(" "), post = after.slice(0, span + 1).join(" ")
  let lead = before.length > span + 1, trail = after.length > span + 1
  const s = Math.max(pre.lastIndexOf(". "), pre.lastIndexOf("? "), pre.lastIndexOf("! "))
  if (s >= 0) { pre = pre.slice(s + 2); lead = false }
  const e = post.search(/[.?!](?:\s|$)/)
  if (e >= 0) { post = post.slice(0, e + 1); trail = false }
  return { lead, pre, word: m[0], post, trail }
}
