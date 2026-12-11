// Running jokes, rituals and call-and-response, found on the device from the
// WHOLE chat (not a sample). Three kinds:
//   phrase    a few words that keep coming back across weeks (callbacks, catchphrases)
//   ritual    the same opener or sign-off, day after day ("gm sunshine", "goodnight my love")
//   response  one line that reliably gets the same answer from someone else ("love you" → "love you more")
// Only counts and a few real excerpts per candidate leave this file; the AI then
// says which ones read as an inside joke, and names the bit.
import type { HLine } from "./generic.ts"
import type { Msg } from "./whatsapp.ts"
import { COMMON_PHRASE, FUNCTION_WORDS } from "./lang.ts"
import { COMMON } from "./slang.ts"
import { LAUGH } from "./laugh.ts"
import { crossed, hasSeconds, privateQuote, replyLinks, sharesTopic } from "./thread.ts"

export type RunKind = "phrase" | "ritual" | "response"
export type Running = {
  id: string
  kind: RunKind
  /** The phrase, opener or call, as most often written. */
  text: string
  /** For "response": the usual answer. */
  reply?: string
  /** Messages (or exchanges) it appears in, and on how many different days. */
  n: number
  days: number
  firstDay: string
  lastDay: string
  /** Uses per person (in Recap.names order). */
  by: number[]
  /** Where it started, and a later use. Real texts. */
  examples: { day: string; lines: HLine[] }[]
  /** Evidence for the review: uses someone else laughed at, and how many different messages it was in. */
  laughed?: number
  forms?: number
  /** From the AI review: a short name for the bit, and what it seems to mean. */
  label?: string
  note?: string
  score?: number
}

const GAP = 10 * 6e4
const DAY = 864e5
// Words too ordinary to make a phrase memorable on their own.
const STOP = new Set(("a an the and or but so to of in on at for with from by is are was were be been am i im i'm you u your ur me my we our us he she it its they them this that these those " +
  "do does did done dont don't not no yes yeah ya ok okay oh ah hmm lol lmao haha hahaha what when where why how who which can could will would should shall " +
  "just like get got go going went come coming have has had want need know think see say said tell told make made let lets let's " +
  "there here now then too also very really well good fine sure all any some one two today tomorrow yesterday time day night morning " +
  "cos coz cuz cause because kind sort lot bit able decided trying try tried gotten getting doing done went gone work working used use thing things something anything nothing still even back again ever never always").split(" "))
// Phrases everyone uses: not a running joke, however often they appear.
const ORDINARY_EN = /^(?:h+i+|hel+o+|he+y+|good (?:morning|night|evening|afternoon)|how are you|what are you doing|what have you been up(?: to)?|how far|are you|i am|i will|i dont|i don't|thank you|thanks|see you|talk later|on my way|i'm|im (?:here|home|coming)|let me|did you|do you|have you|what are you|where are you|are you there|okay|ok|lol|haha|yes|no)$/
const ORDINARY = new RegExp(`${ORDINARY_EN.source}|${COMMON_PHRASE.source}`)
// Answers too generic to count as a call-and-response.
const TRIVIAL = /^(?:ok(?:ay)?|k|kk|yes|yeah|yea|ya|no|nope|lol|lmao|haha+|hehe+|hmm+|alright|sure|cool|nice|true|thanks|thank you|ty|wow|oh|ah|really|what|why|huh|mm+|👍|😂+|🤣+|💀+)$/

/** "Omooo!!" → "omoo"; emoji and punctuation dropped, letters kept in any script. */
export function norm(text: string) {
  return text.toLowerCase().replace(/’/g, "'").replace(/https?:\/\/\S+/g, " ")
    .replace(/(\p{L})\1{2,}/gu, "$1$1").replace(/[^\p{L}\p{N}'\s]/gu, " ").replace(/\s+/g, " ").trim()
}
const words = (s: string) => (s ? s.split(" ") : [])

/** whole: how often it was the entire message (a catchphrase sent on its own). */
type Tally = { n: number; days: number; lastDay: string; first: number; last: number; by: number[]; spelled: Map<string, number>; whole: number }
function tally(map: Map<string, Tally>, key: string, m: Msg, k: number, people: number, spelled?: string) {
  let t = map.get(key)
  if (!t) { t = { n: 0, days: 0, lastDay: "", first: k, last: k, by: Array(people).fill(0), spelled: new Map(), whole: 0 }; map.set(key, t) }
  t.n++; t.by[m.who]++; t.last = k
  if (t.lastDay !== m.day) { t.days++; t.lastDay = m.day }
  if (spelled) t.spelled.set(spelled, (t.spelled.get(spelled) ?? 0) + 1)
}
const usual = (t: Tally, fallback: string) => [...t.spelled].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback
const spanDays = (ms: Msg[], t: Tally) => Math.round((ms[t.last].at - ms[t.first].at) / DAY)

/** Use a real reply link or clear shared wording. A reaction alone stays unpaired. */
function around(ms: Msg[], k: number, seconds: boolean, links: ReturnType<typeof replyLinks>, confirmedReply?: number): HLine[] {
  const current = ms[k]
  const previous = ms[k - 1], next = ms[k + 1]
  const parent = links.targets.get(k)
  const child = confirmedReply ?? links.children.get(k)
  const a = parent ?? (previous && !current.cut && current.at - previous.at <= GAP
    && !crossed(previous, current, seconds) && sharesTopic(previous.text, current.text) ? k - 1 : undefined)
  const b = child ?? (next && !next.cut && next.at - current.at <= GAP
    && !crossed(current, next, seconds) && sharesTopic(current.text, next.text) ? k + 1 : undefined)
  const close = (i: number) => !privateQuote(ms[i].text) && (i === k || (Math.abs(ms[i].at - current.at) <= DAY && ms[i].text.length <= 280))
  let prev = -1
  return [a, k, b].filter((i): i is number => i !== undefined && close(i)).map(i => {
    const m = ms[i]
    const skipped = prev < 0 ? 0 : i - prev - 1
    prev = i
    return { who: m.who, text: m.text, at: m.at, key: i === k, skipped }
  })
}

/**
 * The strongest recurring bits in a chat, best first. `max` caps the result;
 * the caller sends these to the AI review, which keeps the ones that read as inside jokes.
 */
export function findRunning(ms: Msg[], people = 2, max = 8): Running[] {
  if (ms.length < 30) return []
  const seconds = hasSeconds(ms)
  const links = replyLinks(ms)
  const grams = new Map<string, Tally>()
  const openers = new Map<string, Tally>()
  const calls = new Map<string, Tally>() // answered calls; "spelled" holds the answers
  const callTotal = new Map<string, number>()
  const opened: number[] = []

  const normed = ms.map(m => privateQuote(m.text) ? "" : norm(m.text))
  const tokens = normed.map(n => { const ws = words(n); return ws.length <= 40 ? ws : [] })
  // Phrases of 2 to 5 words, counted once per message. Longer phrases are only
  // counted where their first two words already recur, so big chats stay quick.
  // A phrase never ends on a filler word, so it doesn't read as cut off ("no dey try at").
  // "the movie", "to leave": an article or preposition plus one word is just grammar.
  const phrase = (g: string[]) => !(g.length === 2 && /^(?:the|a|an|to|of|in|on|at|for|with|from|by)$/.test(g[0])) && !g.every(w => STOP.has(w) || FUNCTION_WORDS.has(w) || /^\d+$/.test(w)) && !STOP.has(g[g.length - 1]) && !FUNCTION_WORDS.has(g[g.length - 1])
  const pairDays = new Map<string, Tally>()
  ms.forEach((m, k) => {
    const ws = tokens[k], seen = new Set<string>()
    for (let i = 0; i + 2 <= ws.length; i++) { const key = ws[i] + " " + ws[i + 1]; if (!seen.has(key)) { seen.add(key); tally(pairDays, key, m, k, people) } }
  })
  ms.forEach((m, k) => {
    const ws = tokens[k], seen = new Set<string>()
    for (let i = 0; i + 2 <= ws.length; i++) {
      if ((pairDays.get(ws[i] + " " + ws[i + 1])?.days ?? 0) < 4) continue
      for (let size = 2; size <= 5 && i + size <= ws.length; size++) {
        const g = ws.slice(i, i + size)
        const key = g.join(" ")
        if (!phrase(g) || seen.has(key)) continue
        seen.add(key); tally(grams, key, m, k, people)
        if (key === normed[k]) grams.get(key)!.whole++
      }
    }
  })

  ms.forEach((m, k) => {
    const n = normed[k]
    const ws = words(n)
    // Rituals: the first text after 4+ hours of quiet, when it's short.
    const prev = ms[k - 1]
    if ((!prev || m.at - prev.at >= 4 * 36e5) && ws.length && ws.length <= 6 && !TRIVIAL.test(n)) { tally(openers, n, m, k, people, m.text.trim()); opened.push(k) }
    // Call-and-response: a short line that, nearly every time, gets an answer from someone else
    // within 10 minutes ("Chai?" → "Always", "bestie emergency" → "omw"/"talk").
    if (ws.length && ws.length <= 6 && !TRIVIAL.test(n) && !ORDINARY.test(n)) {
      callTotal.set(n, (callTotal.get(n) ?? 0) + 1)
      const j = links.children.get(k) ?? k + 1
      const next = ms[j]
      if (next && (links.targets.get(j) === k || (!next.cut && !next.repliesTo?.length && !crossed(m, next, seconds)))
        && next.who !== m.who && next.at - m.at <= GAP && normed[j] && normed[j] !== n)
        tally(calls, n, m, k, people, next.text.trim())
    }
  })

  const out: Running[] = []
  const example = (t: Tally) => {
    const ex = [{ day: ms[t.first].day, lines: around(ms, t.first, seconds, links) }]
    if (t.last !== t.first && ms[t.last].day !== ms[t.first].day) ex.push({ day: ms[t.last].day, lines: around(ms, t.last, seconds, links) })
    return ex
  }
  const base = (id: string, kind: RunKind, t: Tally) => ({ id, kind, n: t.n, days: t.days, firstDay: ms[t.first].day, lastDay: ms[t.last].day, by: t.by })
  const shared = (t: Tally) => t.by.filter(x => x > 0).length >= 2

  // Phrases: on 4+ days, across 3+ weeks. Longer phrases and ones both people use score higher.
  // Memorable: it has an unusual word ("rich kid"), or it's a catchphrase people send on its own ("i know right").
  const plain = (w: string) => STOP.has(w) || COMMON.has(w) || /^\d+$/.test(w)
  const memorable = (g: string, t: Tally) => words(g).some(w => !plain(w)) || (words(g).length >= 3 && t.whole >= t.n * 0.3)
  const phrases = [...grams].filter(([g, t]) => t.days >= 4 && spanDays(ms, t) >= 21 && !ORDINARY.test(g) && memorable(g, t))
    .map(([g, t]) => ({ g, t, varied: undefined as number | undefined, score: t.days * (1 + 0.35 * (words(g).length - 2)) * (shared(t) ? 1.3 : 1) * Math.min(1, t.days / Math.max(1, t.n) + 0.5) }))
    .sort((a, b) => b.score - a.score)
  // A running joke gets reactions and turns up in new sentences; a routine line is
  // the same message every time. Checked for the top candidates only, in one more pass.
  const shortlist = phrases.slice(0, 60)
  if (shortlist.length) {
    const variety = shortlist.map(() => new Set<string>())
    const laughs = shortlist.map(() => 0)
    ms.forEach((m, k) => {
      const padded = ` ${normed[k]} `
      const j = links.children.get(k) ?? k + 1
      const reply = ms[j]
      const gotLaugh = reply && reply.who !== m.who && reply.at - m.at <= GAP && LAUGH.test(reply.text)
        && (links.targets.get(j) === k || (!reply.cut && !crossed(m, reply, seconds) && sharesTopic(m.text, reply.text)))
      shortlist.forEach((p, i) => {
        if (!padded.includes(` ${p.g} `)) return
        variety[i].add(normed[k])
        if (gotLaugh) laughs[i]++
      })
    })
    shortlist.forEach((p, i) => {
      p.varied = Math.min(1, variety[i].size / Math.max(1, p.t.n))
      // A phrase that comes back in new situations is stronger than stock wording repeated daily.
      p.score = Math.sqrt(p.score) * (variety[i].size >= 3 ? 2.5 : 1) * (1 + 2 * Math.min(1, laughs[i] / p.t.n))
    })
    phrases.sort((a, b) => b.score - a.score)
  }
  // A phrase inside a longer one that's nearly as common is the same bit: keep the longer.
  // Overlapping pieces of one sentence ("no dey try at" / "dey try at all") are one bit too.
  // Two kinds share the places: callbacks (new sentences each time, like "rich aunty") and
  // catchphrases (the same words each time, like "i know right").
  const keptPhrases: typeof phrases = []
  const isCallback = (p: (typeof phrases)[number]) => (p.varied ?? 0) >= 0.5
  const room = { callback: Math.ceil(max / 2), catchphrase: Math.ceil(max / 2) }
  for (const p of phrases) {
    if (keptPhrases.some(q => q.g.includes(p.g) || p.g.includes(q.g) || (q.t.first === p.t.first && q.t.last === p.t.last))) continue
    const longer = phrases.find(q => q.g !== p.g && q.g.includes(p.g) && q.t.days >= p.t.days * 0.7)
    if (longer) continue
    const kind = isCallback(p) ? "callback" : "catchphrase"
    if (!room[kind]) continue
    room[kind]--
    keptPhrases.push(p)
    if (keptPhrases.length >= max) break
  }
  for (const { g, t, score } of keptPhrases) out.push({ ...base(`run-p-${t.first}`, "phrase", t), text: g, examples: example(t), score })

  // Rituals: the same short opener on 5+ days.
  // A ritual is kept by the same person at about the same time of day ("E kaaro o, my children" at 6 am).
  const hours = new Map<string, number[]>()
  for (const k of opened) { const key = normed[k]; const list = hours.get(key) ?? []; list.push(new Date(ms[k].at).getUTCHours()); hours.set(key, list) }
  const steady = (o: string) => { const h = (hours.get(o) ?? []).sort((a, b) => a - b); const mid = h[h.length >> 1]; return h.length ? h.filter(x => Math.abs(x - mid) <= 1).length / h.length : 0 }
  const ritualScore = (o: string, t: Tally) => Math.sqrt(t.days) * (0.4 + Math.max(...t.by) / t.n) * (0.4 + steady(o))
  // Variants of one ritual ("good morning babe" / "good morning baby") count as one: the most used.
  const prefixes = new Set<string>()
  for (const [o, t] of [...openers].filter(([o, t]) => t.days >= 5 && !ORDINARY.test(o)).sort((a, b) => ritualScore(b[0], b[1]) - ritualScore(a[0], a[1]))) {
    const prefix = words(o).slice(0, 2).join(" ")
    if (prefixes.has(prefix)) continue
    prefixes.add(prefix)
    if (prefixes.size > 8) break
    out.push({ ...base(`run-r-${t.first}`, "ritual", t), text: usual(t, o), examples: example(t), score: ritualScore(o, t) })
  }

  // Call-and-response: answered on 3+ days, at least 70% of the times it was said, and with the
  // same answer at least half the time ("Chai?" → "Always"). Any question gets answered; few get the same answer.
  const answer = (t: Tally) => { const best = [...t.spelled].sort((a, b) => b[1] - a[1])[0]; return { text: best?.[0] ?? "", share: best ? best[1] / t.n : 0 } }
  const responseScore = (t: Tally) => Math.sqrt(t.days) * 3 * answer(t).share ** 3
  const qualifies = ([c, t]: [string, Tally]) => t.days >= 3 && t.n >= (callTotal.get(c) ?? 0) * 0.7 && answer(t).share >= 0.5 && !TRIVIAL.test(norm(answer(t).text))
  // A bit stands alone. If the answer is itself always answered the same way (or the call is
  // itself a fixed answer), it's a link in a routine script, not a call-and-response.
  const fixed = new Map([...calls].filter(qualifies).map(([c, t]) => [c, norm(answer(t).text)]))
  const replies = new Set(fixed.values())
  for (const [c, t] of [...calls].filter(x => qualifies(x) && !fixed.has(fixed.get(x[0])!) && !replies.has(x[0])).sort((a, b) => responseScore(b[1]) - responseScore(a[1])).slice(0, 8)) {
    const expected = fixed.get(c)
    const occurrences: { i: number; j: number }[] = []
    for (let i = t.first; i <= t.last; i++) {
      if (normed[i] !== c) continue
      const j = links.children.get(i) ?? i + 1
      const next = ms[j]
      if (next && normed[j] === expected && next.who !== ms[i].who && next.at - ms[i].at <= GAP
        && (links.targets.get(j) === i || (!next.cut && !next.repliesTo?.length && !crossed(ms[i], next, seconds)))) occurrences.push({ i, j })
    }
    const first = occurrences[0], last = occurrences.at(-1)
    if (!first || !last || ms[first.i].day === ms[last.i].day) continue
    const examples = [first, last].map(({ i, j }) => ({ day: ms[i].day, lines: around(ms, i, seconds, links, j) }))
    out.push({ ...base(`run-c-${t.first}`, "response", t), text: ms[first.i].text.trim(), reply: ms[first.j].text, examples, score: responseScore(t) })
  }

  // One entry per bit (call-and-response first, then rituals: the more specific kinds),
  // and room for every kind: phrases take at most about 60% of the places.
  const seen = new Set<string>()
  const unique = [...out.filter(r => r.kind === "response"), ...out.filter(r => r.kind === "ritual"), ...out.filter(r => r.kind === "phrase")].filter(r => {
    const key = norm(r.text)
    if ([...seen].some(s => s.includes(key) || key.includes(s))) return false
    seen.add(key)
    return true
  })
  const others = unique.filter(r => r.kind !== "phrase").sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, Math.floor(max * 0.4))
  const chosen = [...others, ...unique.filter(r => r.kind === "phrase").slice(0, max - others.length)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  // The evidence the review needs to tell a joke from a routine line.
  for (const r of chosen) {
    const key = ` ${norm(r.text)} `, forms = new Set<string>()
    let laughed = 0
    ms.forEach((m, k) => {
      if (!` ${normed[k]} `.includes(key)) return
      forms.add(normed[k])
      const j = links.children.get(k) ?? k + 1
      const next = ms[j]
      if (next && next.who !== m.who && next.at - m.at <= GAP && LAUGH.test(next.text)
        && (links.targets.get(j) === k || (!next.cut && !crossed(m, next, seconds) && sharesTopic(m.text, next.text)))) laughed++
    })
    r.laughed = laughed; r.forms = forms.size
  }
  return chosen
}
