import { findAmebo, type Amebo } from "./amebo.ts"
// Analysis for any two-person chat (the public generator). Runs in the
// browser only. Everything here is counted from the cleaned messages; nothing
// is guessed or written by an AI. Highlights are real, verbatim exchanges
// picked by simple, explainable rules, and the person making the Wrapped can
// drop any of them before sharing.
import type { Msg } from "./whatsapp.ts"
import type { Slang } from "./slang.ts"

export type Two = [number, number]
export type Mode = "couple" | "friends" | "situationship" | "family"
export type Mood = "romantic" | "funny" | "unhinged" | "soft"
export type Style = "plum" | "coral" | "lilac" | "mint" | "gold"
export type Section = "numbers" | "talk" | "highlights" | "amebo" | "awards" | "letter"

export type HLine = { who: 0 | 1; text: string; at: number; key: boolean; skipped: number }
export type Highlight = { id: string; kind: "first" | "romantic" | "funny" | "unhinged" | "love"; title: string; note: string; date: string; lines: HLine[] }
export type AwardItem = { id: string; name: string; who: 0 | 1; line: string; custom?: boolean }

export type GenStats = {
  texts: number; per: Two; words: Two; questions: Two; starters: Two; doubles: Two; night: Two; early: Two
  laughs: Two; loveYou: Two; emojiTotal: Two; avgLen: Two; replyMins: Two
  days: number; active: number; perDay: number
  streak: { days: number; from: string; to: string }
  busiest: { day: string; count: number }
  quietest: { days: number; from: string } | null
  hours: number[]; peakHour: number; weekdays: number[]
  months: { m: string; n: number }[]
  emojis: { e: string; n: number; by: Two }[]
  signatures: { word: string; who: 0 | 1; n: number; other: number }[]
  firstLove: { who: 0 | 1; day: string } | null
  sinceOfficial: { texts: number; days: number } | null
}

export type Recap = {
  v: 1
  /** Gossip stretches (friends): counts from the chat, excerpts verbatim. */
  amebo?: Amebo
  names: [string, string]
  mode: Mode; mood: Mood; style: Style; sections: Section[]
  /** Several moods mixed together (Personalize). The first is also `mood`. */
  moods?: Mood[]
  title: string
  range: [string, string]
  official?: string
  playlist?: string
  /** A single YouTube song (video ID), used instead of a playlist. */
  song?: string
  letter?: string
  closing: string
  excluded: number
  stats: GenStats
  highlights: Highlight[]
  awards: AwardItem[]
  /** Whether AI slang analysis was asked for. */
  ai?: boolean
  /** Slang explained by AI, checked against the chat. Absent when AI analysis is off. */
  slang?: Slang[]
  /** Short AI observations about how they text (no numbers). */
  patterns?: string[]
}

const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu
const SKIN = /[\u{1F3FB}-\u{1F3FF}️]/gu
const LAUGH = /😂|🤣|💀|\b(?:a?ha(?:ha)+h?|lo+l|lmf?ao+|hehe+|kmt+)\b/i
const LAUGH_G = /😂|🤣|💀/gu
// "I love you" said to each other, not "they will love you".
const LOVE = /\bi (?:really |do |still |just )?love (?:you|u)\b|^(?:love (?:you|u)|ily)\b/im
const SWEET = /\b(?:miss(?:ed)? (?:you|u)|proud of (?:you|u)|love (?:you|u)|thank you for|you mean|my (?:baby|love|heart)|good ?night,? (?:love|baby|my))\b|❤️|🥰|😍|💕|💖|💗|🫶/i
const HEART_G = /❤️|🥰|😍|💕|💖|💗|🫶|😘/gu
const STOP = new Set(("the a an and or but if so to of in on at for with from by is are was were be been am i you he she it we they me him her us them my your his its our their this that these those what which who whom when where why how not no yes do does did dont don't im i'm its it's u ur r just like get got go going have has had will would can could should all any some more most very too also then than there here out up down off over again now ok okay oh lol haha yeah ya na abi sha o ooo because about really think know want need time today make said them then well even still much thing things come back good sure there where thats youre cant dont didnt doesnt isnt wont ive ill one two see let way day".split(" ")))

const day = (t: number) => new Date(t).toISOString().slice(0, 10)
const two = (f: (w: 0 | 1) => number): Two => [f(0), f(1)]
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
const addDays = (d: string, n: number) => day(Date.parse(d) + n * 864e5)
const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1

export function computeStats(ms: Msg[], official?: string): GenStats {
  const per: Two = [0, 0], words: Two = [0, 0], questions: Two = [0, 0], starters: Two = [0, 0], doubles: Two = [0, 0]
  const night: Two = [0, 0], early: Two = [0, 0], laughs: Two = [0, 0], loveYou: Two = [0, 0], emojiTotal: Two = [0, 0], chars: Two = [0, 0]
  const replies: [number[], number[]] = [[], []]
  const hours = Array(24).fill(0), weekdays = Array(7).fill(0)
  const byDay = new Map<string, number>(), byMonth = new Map<string, number>()
  const emo = new Map<string, Two>()
  const wordBy = new Map<string, Two>()
  let firstLove: GenStats["firstLove"] = null
  ms.forEach((m, i) => {
    const w = m.who, prev = ms[i - 1]
    per[w]++
    chars[w] += m.text.length
    const toks = m.text.toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? []
    words[w] += toks.length
    if (m.text.includes("?")) questions[w]++
    if (m.hour < 4) night[w]++
    if (m.hour >= 5 && m.hour < 7) early[w]++
    if (LAUGH.test(m.text)) laughs[w]++
    if (LOVE.test(m.text)) { loveYou[w]++; firstLove ??= { who: w, day: m.day } }
    hours[m.hour]++
    weekdays[new Date(m.at).getUTCDay()]++
    byDay.set(m.day, (byDay.get(m.day) ?? 0) + 1)
    byMonth.set(m.day.slice(0, 7), (byMonth.get(m.day.slice(0, 7)) ?? 0) + 1)
    for (const e of m.text.match(EMOJI) ?? []) {
      const k = e.replace(SKIN, "")
      const c = emo.get(k) ?? [0, 0]; c[w]++; emo.set(k, c); emojiTotal[w]++
    }
    for (const t of new Set(toks)) {
      if (t.length < 3 || STOP.has(t)) continue
      const c = wordBy.get(t) ?? [0, 0]; c[w]++; wordBy.set(t, c)
    }
    if (!prev || m.at - prev.at >= 6 * 36e5) starters[w]++
    else if (prev.who !== w && m.at - prev.at < 12 * 36e5) replies[w].push((m.at - prev.at) / 6e4)
    // A double text: sending again after 30+ minutes with no reply in between.
    if (prev && prev.who === w && m.at - prev.at >= 30 * 6e4) doubles[w]++
  })

  const days = [...byDay.keys()].sort()
  const first = days[0] ?? "", last = days[days.length - 1] ?? ""
  let streak = { days: 0, from: first, to: first }, run = 0, runFrom = first, quietest: GenStats["quietest"] = null
  days.forEach((d, i) => {
    const gap = i ? span(days[i - 1], d) - 2 : 0 // days with no texts in between
    if (i && gap === 0) run++
    else { run = 1; runFrom = d }
    if (gap > 0 && (!quietest || gap > quietest.days)) quietest = { days: gap, from: addDays(days[i - 1], 1) }
    if (run > streak.days) streak = { days: run, from: runFrom, to: d }
  })
  const busiest = [...byDay].reduce((b, [d, n]) => (n > b.count ? { day: d, count: n } : b), { day: first, count: 0 })
  const calendar = first ? span(first, last) : 0

  // Signature words: used at least 25 times, 85%+ of the time by one person.
  const signatures = [...wordBy].map(([word, c]) => {
    const who = (c[0] >= c[1] ? 0 : 1) as 0 | 1
    return { word, who, n: c[who], other: c[1 - who] }
  }).filter(x => x.n >= 25 && x.n / (x.n + x.other) >= 0.85).sort((a, b) => b.n - a.n).slice(0, 6)

  let sinceOfficial: GenStats["sinceOfficial"] = null
  if (official && first) {
    const after = ms.filter(m => m.day >= official)
    if (after.length) sinceOfficial = { texts: after.length, days: span(official < first ? first : official, last) }
  }

  return {
    texts: ms.length, per, words, questions, starters, doubles, night, early, laughs, loveYou, emojiTotal,
    avgLen: two(w => (per[w] ? Math.round(chars[w] / per[w]) : 0)),
    replyMins: two(w => Math.round(median(replies[w]) * 10) / 10),
    days: calendar, active: days.length, perDay: calendar ? Math.round(ms.length / calendar) : 0,
    streak, busiest, quietest, hours, peakHour: hours.indexOf(Math.max(...hours)), weekdays,
    months: [...byMonth].sort().map(([m, n]) => ({ m, n })),
    emojis: [...emo].map(([e, by]) => ({ e, n: by[0] + by[1], by })).sort((a, b) => b.n - a.n).slice(0, 8),
    signatures, firstLove, sinceOfficial,
  }
}

/* ---------- Highlights: real exchanges, picked by rule ---------- */

const MAX_LINE = 360
/** Up to `before` messages before the key line and `after` after it, all within two hours and none too long. */
// An excerpt is one stretch of conversation: consecutive texts no more than
// GAP apart. Before the key line: what led to it. After: the other person's
// answer, and nothing past it, so every excerpt reads as one exchange.
const GAP = 10 * 6e4
// A removed photo or voice note between two texts breaks the thread: what
// follows may be answering the picture, so excerpts never cross one.
function window(ms: Msg[], k: number, before = 3, after = 3, onTopic: (m: Msg) => boolean = () => false): HLine[] | null {
  if (ms[k].text.length > MAX_LINE) return null
  const ok = (i: number) => ms[i].text.length <= MAX_LINE
  let a = k
  while (a > 0 && k - a < before && !ms[a].cut && ms[a].at - ms[a - 1].at <= GAP && ok(a - 1)) a--
  // Don't open on the other person's half-finished burst: start where a speaker begins.
  while (a < k && a > 0 && ms[a - 1].who === ms[a].who && ms[a].at - ms[a - 1].at <= GAP) a++
  let b = k
  let replied = false
  while (b < ms.length - 1 && b - k < after && !ms[b + 1].cut && ms[b + 1].at - ms[b].at <= GAP && ok(b + 1)) {
    const next = ms[b + 1]
    if (next.who === ms[k].who && replied) break // the answer is over
    // Their own next text stays only if it continues the same thought (more hearts, more laughing…).
    if (next.who === ms[k].who && (b > k || !onTopic(next))) break
    if (next.who !== ms[k].who) replied = true
    b++
  }
  return ms.slice(a, b + 1).map((m, i) => ({ who: m.who, text: m.text, at: m.at, key: a + i === k, skipped: 0 }))
}

type Cand = { k: number; score: number }
function pick(ms: Msg[], cands: Cand[], n: number, taken: Set<string>) {
  const out: number[] = []
  for (const c of cands.sort((x, y) => y.score - x.score)) {
    const wk = ms[c.k].day.slice(0, 8) + Math.floor(+ms[c.k].day.slice(8) / 7) // roughly one per week
    if (taken.has(wk)) continue
    taken.add(wk); out.push(c.k)
    if (out.length >= n) break
  }
  return out
}

/** more > 1 returns extra candidates for the AI to choose from. */
export function findHighlights(ms: Msg[], names: [string, string], more = 1): Highlight[] {
  if (ms.length < 4) return []
  const out: Highlight[] = []
  const taken = new Set<string>()
  const date = (k: number) => ms[k].day
  const TITLES: Record<string, ((a: string, b: string) => string)[]> = {
    funny: [(a, b) => `${a} had ${b} on the floor`, a => `${a}, comedian (allegedly)`, (a, b) => `The day ${a} broke ${b}`, a => `${a} ate and left no crumbs`],
    romantic: [a => `${a}, being soft`, a => `${a} meant every word`, (a, b) => `${a} on ${b}`],
    unhinged: [a => `${a} lost it a little`, a => `${a}, typing in capitals`, a => `No thoughts, just ${a}`],
  }
  const used: Record<string, number> = {}
  const titled = (kind: string, k: number) => { const list = TITLES[kind]; const i = used[kind] = (used[kind] ?? -1) + 1; return list[i % list.length](names[ms[k].who], names[1 - ms[k].who]) }
  const onTopic: Partial<Record<Highlight["kind"], (m: Msg) => boolean>> = {
    romantic: m => SWEET.test(m.text) || !!m.text.match(HEART_G),
    unhinged: m => m.text === m.text.toUpperCase() && /\p{Lu}{3}/u.test(m.text),
  }
  const add = (k: number, kind: Highlight["kind"], title: string, note: string, before?: number, after?: number) => {
    const lines = window(ms, k, before, after, onTopic[kind])
    if (lines && lines.length >= 2) out.push({ id: `${kind}-${k}`, kind, title, note, date: date(k), lines })
  }

  // The very first message in the export (and what came right after).
  add(0, "first", "Where this chat begins", "The first message in the export.", 0, 4)

  // The first "love you", from either side.
  const fl = ms.findIndex(m => LOVE.test(m.text))
  if (fl >= 0) add(fl, "love", "The first “love you” on record", `${names[ms[fl].who]} said it first, at least in this export.`)

  // Funny: a line the other person laughed at, hard, within their next three texts.
  const funny: Cand[] = []
  ms.forEach((m, k) => {
    if (m.text.length < 12 || LAUGH.test(m.text) || /\bhttps?:/i.test(m.text)) return
    // The laugh has to answer this exact line: the very next text is the other
    // person's, within 10 minutes (their second text may add to the laugh).
    const next = ms[k + 1]
    if (!next || next.cut || next.who === m.who || next.at - m.at > GAP || !LAUGH.test(next.text)) return
    // Mostly laughing, not a reply about something else with a 😂 on the end.
    if (next.text.replace(LAUGH_G, "").replace(/[\p{Extended_Pictographic}\s.!?,️]/gu, "").length > 25) return
    let score = 0
    for (let j = k + 1; j < Math.min(ms.length, k + 3) && ms[j].who === next.who && ms[j].at - m.at <= GAP; j++)
      score += (ms[j].text.match(LAUGH_G)?.length ?? 0) + (LAUGH.test(ms[j].text) ? 2 : 0)
    if (score >= 4) funny.push({ k, score })
  })
  for (const k of pick(ms, funny, 4 * more, taken)) add(k, "funny", titled("funny", k), "The line that got the biggest laugh that week.")

  // Romantic: the sweetest texts, by hearts and sweet words.
  const sweet: Cand[] = []
  ms.forEach((m, k) => {
    if (!SWEET.test(m.text) || m.text.length < 20) return
    sweet.push({ k, score: (m.text.match(HEART_G)?.length ?? 0) * 2 + (SWEET.test(m.text) ? 3 : 0) + Math.min(m.text.length, 240) / 60 })
  })
  for (const k of pick(ms, sweet, 3 * more, taken)) add(k, "romantic", titled("romantic", k), "One of the sweetest texts in the chat.")

  // Unhinged: shouting in capitals, keysmashes, punctuation storms.
  const wild: Cand[] = []
  ms.forEach((m, k) => {
    // Real words only: codes, wallet addresses and links aren't someone shouting.
    if (/\S{25,}|https?:|\p{L}*\d\p{L}*\d/u.test(m.text) || (m.text.match(/\p{L}{2,}/gu)?.length ?? 0) < 3) return
    const letters = m.text.replace(/[^\p{L}]/gu, "")
    const caps = letters.length >= 10 && letters === letters.toUpperCase() && /\p{Lu}/u.test(letters) ? letters.length : 0
    const storm = (m.text.match(/[!?]{3,}/g)?.length ?? 0) * 4
    const smash = /\b[asdfghjkl]{7,}\b/i.test(m.text) ? 10 : 0
    const score = caps + storm + smash
    if (score >= 14) wild.push({ k, score })
  })
  for (const k of pick(ms, wild, 3 * more, taken)) add(k, "unhinged", titled("unhinged", k), "Volume: maximum.")

  return out.sort((a, b) => a.lines[0].at - b.lines[0].at)
}

/* ---------- Awards: only when there is a clear winner ---------- */

export function findAwards(s: GenStats, names: [string, string]): AwardItem[] {
  const out: AwardItem[] = []
  const f = (n: number) => n.toLocaleString("en-GB")
  const award = (id: string, name: string, v: Two, line: (w: 0 | 1, l: 0 | 1) => string, lowerWins = false, margin = 1.15) => {
    const [a, b] = v
    if (!a && !b) return
    const w = (lowerWins ? (a > 0 && (a <= b || !b) ? 0 : 1) : a >= b ? 0 : 1) as 0 | 1
    const l = (1 - w) as 0 | 1
    const hi = Math.max(a, b), lo = Math.min(a, b)
    if (lo > 0 && hi / lo < margin) return
    out.push({ id, name, who: w, line: line(w, l) })
  }
  award("double", "Double Text Champion", s.doubles, (w, l) => `${f(s.doubles[w])} double texts, sent after 30+ minutes of silence. ${names[l]}: ${f(s.doubles[l])}.`)
  award("night", "Certified Night Owl", s.night, (w, l) => `${f(s.night[w])} texts between midnight and 4 AM. ${names[l]}: ${f(s.night[l])}.`)
  award("early", "Early Bird Special", s.early, (w, l) => `${f(s.early[w])} texts between 5 and 7 AM. ${names[l]}: ${f(s.early[l])}.`)
  award("questions", "Chief Question Officer", s.questions, (w, l) => `${f(s.questions[w])} texts with a question mark. ${names[l]}: ${f(s.questions[l])}.`)
  award("starter", "The Conversation Starter", s.starters, (w, l) => `Opened the chat ${f(s.starters[w])} times after 6+ hours of quiet. ${names[l]}: ${f(s.starters[l])}.`)
  award("essay", "The Essay Writer", s.avgLen, (w, l) => `${f(s.avgLen[w])} characters per text on average. ${names[l]}: ${f(s.avgLen[l])}.`, false, 1.2)
  award("laugh", "Laugh Track", s.laughs, (w, l) => `${f(s.laughs[w])} texts laughing (😂, 🤣, 💀, haha, lol…). ${names[l]}: ${f(s.laughs[l])}.`)
  award("emoji", "Emoji Overlord", s.emojiTotal, (w, l) => `${f(s.emojiTotal[w])} emojis sent. ${names[l]}: ${f(s.emojiTotal[l])}.`)
  if (s.replyMins[0] && s.replyMins[1]) award("fast", "Fastest Thumbs", s.replyMins, (w, l) => `Typical reply in ${s.replyMins[w]} min. ${names[l]}: ${s.replyMins[l]} min.`, true, 1.25)
  return out
}

/** Everything the deck needs, for the chosen people and dates. */
export function buildRecap(all: Msg[], o: Omit<Recap, "v" | "stats" | "highlights" | "awards" | "excluded" | "slang" | "patterns" | "amebo"> & { excluded: number }): Recap {
  const ms = all.filter(m => m.day >= o.range[0] && m.day <= o.range[1])
  const stats = computeStats(ms, o.official)
  const amebo = o.sections.includes("amebo") ? findAmebo(ms) : undefined
  return { v: 1, ...o, stats, highlights: findHighlights(ms, o.names), awards: findAwards(stats, o.names), ...(amebo?.sessions ? { amebo } : {}) }
}
