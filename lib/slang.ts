// Slang: the chat picks candidates and real example messages; an AI explains
// which ones are slang and what they mean; then every answer is checked back
// against the candidates, so terms, counts and quotes are always real.
// Only these candidates and examples (never the whole chat) are sent for analysis.
import type { Msg } from "./whatsapp.ts"
import type { Mode, Mood } from "./generic.ts"

export type Two = number[]
export type SlangUse = { who: number; text: string; at: number }
/** who: the person who owns the word (75%+ of uses), or -1 when it's shared. */
export type Slang = { term: string; meaning: string; who: number; n: Two; uses: SlangUse[] }
export type SlangCandidate = { term: string; n: Two; examples: (SlangUse & { id: number })[] }
export type ChatSample = { id: number; lines: { who: number; text: string }[] }
export type SlangInput = { names: string[]; candidates: SlangCandidate[]; signals?: Record<string, number>; addedModes?: Mode[]; addedMoods?: Mood[]; samples?: ChatSample[]; relationshipSamples?: import("./decide.ts").RelationshipSample[] }
export type SlangAnswer = { slang?: { term?: unknown; meaning?: unknown; examples?: unknown }[]; patterns?: unknown }
export type SlangResult = { slang: Slang[]; patterns: string[] }

// Plain English function words. Pidgin and slang (abi, sha, na, o, omo…) are deliberately NOT here.
export const COMMON = new Set((["the a an and or but if so to of in on at for with from by is are was were be been being am i you he she it we they me him her us them my your his its our their this that these those what which who whom when where why how not no yes do does did done have has had will would can could should shall may might must ",
  "dont don't im i'm it's its isn't isnt wasn't aren't can't cant won't wont didn't didnt doesn't doesnt haven't hasn't i've ive i'll ill i'd you're youre you've you'll he's she's we're they're that's thats there's what's whats let's ",
  "just like get got go going gone went come came make made take took give gave say said tell told know knew think thought want need see saw look feel felt find keep put let work call try use mean ",
  "all any some more most very too also then than there here out up down off over again now still even only much many such own same other another each every both few ",
  "one two three first last next new old good great right well back time day today tomorrow yesterday night morning week thing things way something nothing anything everything someone people man ",
  "really actually because about after before while until into through around why okay ok yeah yes no not oh hey hi hello thanks thank please sorry sure maybe ", "as can an by him his had their does being could which since always never already probably better before start use eat buy watch sleep home work nice doing trying person money food life hope same bad call name feel talk sent send wait ready late early long little big small free fine real true"].join("").split(" ")))

const squeeze = (t: string) => t.replace(/(\p{L})\1{2,}/gu, "$1$1") // "omooo" → "omoo"

const PARTICLES = new Set("na dey abi sha o oh abeg wetin una sef don".split(" "))
const FRAGMENTS = new Set("na dey o oh wetin una sef don".split(" "))
const PIDGIN_PHRASES = /^(?:how far|no wahala|no vex|na so|e no easy|e be like|how (?:you|una) dey|wetin (?:happen|dey happen|be this|be that))$/

/** Short exchanges distributed across the chat. Stop at long pauses and removed media. */
export function chatSamples(ms: Msg[], connected?: (a: number, b: number) => boolean, replies?: ReadonlyMap<number, number>): ChatSample[] {
  const windows: ChatSample[] = []
  const used = new Set<number>()
  for (let i = 0; i < ms.length - 1; i++) {
    const j = replies?.get(i) ?? i + 1
    const first = ms[i], next = ms[j]
    if (used.has(i) || used.has(j) || first.who === next.who || next.at - first.at > 10 * 6e4) continue
    if (connected ? !connected(i, j) : next.cut) continue
    if ([first, next].some(m => m.text.length > 220 || /https?:\/\/|www\./i.test(m.text))) continue
    if ((first.text + next.text).replace(/[^\p{L}]/gu, "").length < 18) continue
    const lines = [first, next]
    const third = ms[j + 1]
    if (third && !used.has(j + 1) && (connected ? connected(j, j + 1) : !third.cut)
      && third.at - next.at <= 10 * 6e4 && third.text.length <= 220 && !/https?:\/\/|www\./i.test(third.text)) { lines.push(third); used.add(j + 1) }
    windows.push({ id: i, lines: lines.map(({ who, text }) => ({ who, text })) })
    used.add(i); used.add(j)
  }
  const count = Math.min(8, windows.length)
  return Array.from({ length: count }, (_, i) => windows[Math.floor((i + 0.5) * windows.length / count)])
}

/** Pull phrases and distinctive words from the selected conversation. */
export function slangCandidates(ms: Msg[], names: string[], max = 180): SlangInput {
  const people = ms.reduce((n, m) => Math.max(n, m.who + 1), names.length)
  const total = (c: Two) => c.reduce((a, b) => a + b, 0)
  const skip = new Set(names.flatMap(n => n.toLowerCase().split(/\s+/)))
  const re = /\p{L}[\p{L}']*/gu
  const count = new Map<string, Two>()
  const tokens = ms.map(m => {
    const terms = new Set<string>()
    const text = m.text.toLowerCase().replace(/’/g, "'").replace(/https?:\/\/\S+|www\.\S+/g, "\n")
    for (const clause of text.split(/[.!?,;:\n\r]+/)) {
      const words = clause.match(re) ?? []
      for (const word of words) {
        const token = squeeze(word)
        if (token.length >= 2 && !COMMON.has(token) && !skip.has(token) && !FRAGMENTS.has(token)) terms.add(token)
      }
      for (let start = 0; start < words.length - 1; start++) {
        for (let size = 2; size <= 5 && start + size <= words.length; size++) {
          const chunk = words.slice(start, start + size)
          const term = chunk.join(" ")
          if (term.length > 40 || chunk.some(w => skip.has(w))) continue
          if (PIDGIN_PHRASES.test(term) || chunk.some(w => PARTICLES.has(w)) || size === words.length) terms.add(term)
        }
      }
    }
    return terms
  })
  tokens.forEach((terms, i) => {
    for (const term of terms) {
      const counts = count.get(term) ?? Array(people).fill(0)
      counts[ms[i].who]++
      count.set(term, counts)
    }
  })
  const rank = (term: string, counts: Two) => (PIDGIN_PHRASES.test(term) ? 2 : term.includes(" ") ? 1 : 0) * 10 + Math.log2(total(counts))
  const top = [...count]
    .filter(([term, counts]) => PIDGIN_PHRASES.test(term) || total(counts) >= (term.includes(" ") ? 2 : 6))
    .sort(([a, ac], [b, bc]) => rank(b, bc) - rank(a, ac))
    .slice(0, max)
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

/**
 * When the AI can't help: the phrases (two or more words) this chat says most, straight from the chat.
 * Counts and the example message are real; there is no explanation, so the meaning line says only that.
 */
export function fallbackSlang(input: SlangInput, max = 5): Slang[] {
  return input.candidates
    .filter(c => c.term.includes(" ") && c.examples.length && c.n.reduce((a, b) => a + b, 0) >= 5 && !c.term.split(" ").every(w => COMMON.has(w)))
    .sort((a, b) => b.n.reduce((p, q) => p + q, 0) - a.n.reduce((p, q) => p + q, 0))
    .slice(0, max)
    .map(c => {
      const all = c.n.reduce((p, q) => p + q, 0)
      return { term: c.term, meaning: "a phrase you keep coming back to", who: c.n.findIndex(x => x >= all * 0.75), n: c.n, uses: c.examples.slice(0, 1).map(({ who, text, at }) => ({ who, text, at })) }
    })
}

/** Keeps only answers that match a candidate, with real examples; counts come from the chat, not the AI. */
export function applySlang(input: SlangInput, answer: SlangAnswer, max = 8): SlangResult {
  const byTerm = new Map(input.candidates.map(c => [c.term, c]))
  const seen = new Set<string>()
  const slang: Slang[] = []
  for (const a of Array.isArray(answer.slang) ? answer.slang : []) {
    const term = typeof a.term === "string" ? a.term.toLowerCase().trim().replace(/\s+/g, " ").replace(/’/g, "'") : ""
    const c = byTerm.get(term)
    const meaning = typeof a.meaning === "string" ? a.meaning.trim().slice(0, 140) : ""
    if (!c || !meaning || seen.has(term) || FRAGMENTS.has(term)) continue
    const ids = Array.isArray(a.examples) ? a.examples.filter((x): x is number => typeof x === "number") : []
    const uses = c.examples.filter(e => ids.includes(e.id)).map(({ who, text, at }) => ({ who, text, at }))
    if (!uses.length) uses.push(...c.examples.slice(0, 1).map(({ who, text, at }) => ({ who, text, at })))
    if (!uses.length) continue // no real message to show it in, so it stays out
    const all = c.n.reduce((p, q) => p + q, 0)
    const who = c.n.findIndex(x => x >= all * 0.75)
    seen.add(term)
    slang.push({ term, meaning, who, n: c.n, uses: uses.slice(0, 2) })
  }
  slang.sort((a, b) => Number(b.term.includes(" ")) - Number(a.term.includes(" ")))
  // Observations are words only: anything with a number is dropped, since counts must come from the chat.
  const sampleIds = new Set(input.samples?.map(s => s.id))
  const patterns = (Array.isArray(answer.patterns) ? answer.patterns : []).flatMap(p => {
    if (!input.samples && typeof p === "string") return [p]
    if (!p || typeof p !== "object") return []
    const { observation, evidence } = p as { observation?: unknown; evidence?: unknown }
    if (typeof observation !== "string" || !Array.isArray(evidence)) return []
    const cited = new Set(evidence.filter(id => typeof id === "number" && sampleIds.has(id)))
    return cited.size >= 2 ? [observation] : []
  }).filter(p => !!p.trim() && !/\d/.test(p)).map(p => p.trim().slice(0, 160))
  return { slang: slang.slice(0, max), patterns: [...new Set(patterns)].slice(0, 3) }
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
