// One cleaned dataset → every number in the story, the guesses, the awards,
// the PDF and the PNG cards. Nothing downstream recounts anything.

import { cleanTexts, dayOf, parseRecords, PEOPLE, type ChatRecord, type Kind, type Person, type Text } from "./chat.ts"
import { EXCHANGES, type ExchangeSpec } from "./curation.ts"

export const RULES_VERSION = "2026-12-11.1"
export const OFFICIAL = "2025-09-10"
export const END = "2026-12-10"

type Pair = Record<Person, number>
export type ExchangeLine = { sender: Person; text: string; at: number; key: boolean; skipped: number }
export type Exchange = { id: string; title: string; note?: string; date: string; lines: ExchangeLine[] }

const pair = (f: (p: Person) => number): Pair => ({ Hassana: f("Hassana"), Assad: f("Assad") })
const tally = <T extends string | number>(items: T[]) => {
  const m = new Map<T, number>()
  for (const x of items) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
}
const dayCount = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1

const EMOJI = /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*)*/gu
const baseEmoji = (e: string) => e.replace(/[\u{1F3FB}-\u{1F3FF}️]/gu, "")
const NOT_FUNNY = /\bnot (?:even )?funn+y\b|\bunfunny\b/i
const LOVE_YOU = /\blove (?:you+|u)\b/i
const RICH_KID = /\brich kid\b/i
const OLD = /\bold (?:man|age)\b|\boldie\b|\bolderness\b|\bancient of days\b|\bbaby from the 80/i

// Expressions to test for ownership: a word "belongs" to someone when they
// sent at least 85% of the texts that use it (and it shows up 50+ times).
const SIGNATURES: { label: string; re: RegExp }[] = [
  { label: "Nawa", re: /\bnawa\b/i },
  { label: "Women <<<", re: /\bwomen\s*(?:<{2,}|❌)/i },
  { label: "Okay", re: /^ok(?:a+y+|ay)\b/i },
  { label: "Omo", re: /\bomo\b/i },
  { label: "Thank you", re: /\bthank you\b/i },
  { label: "Get out", re: /\bget out\b/i },
  { label: "Abeg", re: /\babeg\b/i },
  { label: "Sha", re: /\bsha\b/i },
  { label: "Ancient of days", re: /\bancient of days\b/i },
]

// Habits: each is counted as texts that match, over the relationship.
const SORRY = /\bsorr+y+\b/i
// "Eyya sorry", "sorry about that", "sorry to hear": sympathy, not an apology.
const SYMPATHY = /\b(?:eyy?a+h?|ehya|awn?|aww+|ah+|oh+)\b[\s,.…!]*(?:so )?sorr+y|\bsorry (?:about (?:that|the|your|her|his)|to hear|for your loss|for (?:the|her|his) loss)|\bso sorry\b(?! for)|\bsorry o+\b/i
// Only unmistakable apologies; a bare "Sorry" could be either, so it isn't counted here.
const APOLOGY = /\bmy bad\b(?=\s*(?:$|[^\p{L}\s]|i\b|my\b|o+\b|ba?be?y?\b|baby\b|sorry))|\bforgive me\b|\bi apologi[sz]e|\bapologies\b(?! accepted)|\b(?:i'?m|i am|am) (?:so |very |really )?sorry\b(?! (?:about|to hear|for your))|\bsorry (?:for (?:the late|keeping|not|being|ignoring|making|disturbing|everything|my)|i (?:was|slept|didn|did|forgot|fell|missed|couldn|just|wasn|dozed))/iu
const HABITS = {
  eaten: /\b(?:have|did) you (?:eaten|eat)\b|\bwhat did you eat\b|\bhave you had (?:lunch|dinner|breakfast)/i,
  home: /\b(?:are you|did you get|have you gotten|have you reached) home\b|\bget home safe/i,
  day: /\bhow (?:was|is|'?s) (?:your|ur) day\b/i,
  doing: /\bwyd\b|\bwhat are you doing\b|\bwhat you dey do\b/i,
  goodMorning: /\bgood ?morning|\bmorning (?:baby|babe|love)/i,
  goodNight: /\bgood ?night|\bsleep well|\bnight night/i,
  thanks: /\bthank(?:s| you| u)\b|\bthanku\b/i,
  missYou: /\bmiss(?:ed|ing)? (?:you|u)\b/i,
  toldYou: /\bi (?:told|said) (?:you|u)\b/i,
  jealous: /\bjealous\b/i,
  hungry: /\b(?:i'?m|am|i am) (?:so |very )?hungry\b/i,
  tired: /\b(?:i'?m|am|i am) (?:so |very )?(?:tired|exhausted|sleepy)\b/i,
}

function habits(rel: Text[]) {
  const count = (re: RegExp, rows = rel) => pair(p => rows.filter(r => r.sender === p && re.test(r.text)).length)
  const sorryRows = rel.filter(r => SORRY.test(r.text))
  const h = Object.fromEntries(Object.entries(HABITS).map(([k, re]) => [k, count(re)])) as Record<keyof typeof HABITS, Pair>
  // The day starts at 4 AM, so a 1 AM goodnight still belongs to the night before.
  const days = new Map<string, Text[]>()
  for (const r of rel) { const d = dayOf(r.at - 4 * 36e5); days.set(d, [...(days.get(d) ?? []), r]) }
  const first = pair(p => [...days.values()].filter(d => d[0].sender === p).length)
  const last = pair(p => [...days.values()].filter(d => d.at(-1)!.sender === p).length)
  // Reply time: the first text after the other person's, within 6 hours.
  const waits: Record<Person, number[]> = { Hassana: [], Assad: [] }
  for (let i = 1; i < rel.length; i++) { const a = rel[i - 1], b = rel[i]; if (a.sender !== b.sender && b.at - a.at < 6 * 36e5) waits[b.sender].push(b.at - a.at) }
  const median = (xs: number[]) => { const v = [...xs].sort((x, y) => x - y); return v.length ? v[v.length >> 1] : 0 }
  const longest = rel.reduce((m, r) => (r.text.length > m.text.length ? r : m), rel[0])
  return {
    sorry: {
      all: count(SORRY),
      sympathy: count(SYMPATHY, sorryRows),
      apology: count(APOLOGY, rel.filter(r => !SYMPATHY.test(r.text))),
    },
    checkIns: { ...pair(p => (["eaten", "home", "day", "doing"] as const).reduce((n, k) => n + h[k][p], 0)), eaten: h.eaten, home: h.home, day: h.day, doing: h.doing },
    ...h,
    firstOfDay: first, lastOfDay: last, days: days.size,
    replyMedian: pair(p => median(waits[p])),
    replyUnderMinute: pair(p => (waits[p].length ? Math.round((waits[p].filter(w => w < 6e4).length / waits[p].length) * 100) : 0)),
    longest: longest ? { sender: longest.sender, day: longest.day, words: longest.text.match(/\S+/g)?.length ?? 0 } : null,
  }
}

export function matchExchanges(texts: Text[], specs: ExchangeSpec[] = EXCHANGES) {
  const norm = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").toLowerCase()
  const found: Exchange[] = []
  const missing: string[] = []
  for (const spec of specs) {
    const start = texts.findIndex(t => t.day === spec.date)
    if (start < 0) { missing.push(spec.id); continue }
    const limit = Date.parse(spec.date) + 2 * 864e5
    const lines: ExchangeLine[] = []
    let cursor = start
    let ok = true
    for (const line of spec.lines) {
      let i = cursor
      while (i < texts.length && texts[i].at < limit && !(texts[i].sender === line.s && norm(texts[i].text).includes(norm(line.has)))) i++
      if (i >= texts.length || texts[i].at >= limit) { ok = false; break }
      lines.push({ sender: texts[i].sender, text: texts[i].text, at: texts[i].at, key: !!line.key, skipped: lines.length ? i - cursor : 0 })
      cursor = i + 1
    }
    if (ok) found.push({ id: spec.id, title: spec.title, note: spec.note, date: spec.date, lines })
    else missing.push(spec.id)
  }
  return { found, missing }
}

function streak(days: string[]) {
  let best = { length: 0, start: "", end: "" }, run = 0, start = "", prev = 0
  for (const d of [...new Set(days)].sort()) {
    const t = Date.parse(d)
    if (t - prev === 864e5) run++
    else { run = 1; start = d }
    if (run > best.length) best = { length: run, start, end: d }
    prev = t
  }
  return best
}

function period(rows: Text[], all: Text[], from: string, to: string) {
  const index = new Map(all.map((t, i) => [t, i]))
  const by = (p: Person) => rows.filter(r => r.sender === p)
  const days = tally(rows.map(r => r.day))
  const hours = Array.from({ length: 24 }, (_, h) => rows.filter(r => r.hour === h).length)
  const peak = hours.indexOf(Math.max(...hours))
  const months = tally(rows.map(r => r.day.slice(0, 7))).sort((a, b) => a[0].localeCompare(b[0]))
  const prevOf = (r: Text) => { const i = index.get(r)!; return i > 0 ? all[i - 1] : undefined }
  const starters = rows.filter(r => { const p = prevOf(r); return !p || r.at - p.at >= 6 * 36e5 })
  const doubles = rows.filter(r => { const p = prevOf(r); return p && p.sender === r.sender && r.at - p.at >= 30 * 6e4 })
  const calendarDays = dayCount(from, to)
  return {
    from, to,
    texts: rows.length,
    calendarDays,
    activeDays: days.length,
    perDay: Math.round(rows.length / calendarDays),
    byPerson: pair(p => by(p).length),
    words: pair(p => by(p).reduce((n, r) => n + (r.text.match(/\S+/g)?.length ?? 0), 0)),
    questions: pair(p => by(p).filter(r => r.text.includes("?")).length),
    starters: pair(p => starters.filter(r => r.sender === p).length),
    doubleTexts: pair(p => doubles.filter(r => r.sender === p).length),
    night: pair(p => by(p).filter(r => r.hour < 4).length),
    early: pair(p => by(p).filter(r => r.hour >= 5 && r.hour < 7).length),
    streak: streak(rows.map(r => r.day)),
    busiestDay: { day: days[0]?.[0] ?? "", count: days[0]?.[1] ?? 0 },
    months: months.map(([month, count]) => ({ month, count, days: month === from.slice(0, 7) || month === to.slice(0, 7)
      ? new Set(rows.filter(r => r.day.startsWith(month)).map(r => r.day)).size : new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate() })),
    hours, peakHour: { hour: peak, count: hours[peak] },
    weekdays: Array.from({ length: 7 }, (_, d) => rows.filter(r => new Date(r.at).getUTCDay() === d).length),
  }
}

export function analyze(raw: string) {
  const records: ChatRecord[] = parseRecords(raw)
  const all = cleanTexts(records)
  const pre = all.filter(t => t.day < OFFICIAL)
  const rel = all.filter(t => t.day >= OFFICIAL && t.day <= END)
  const excluded = Object.fromEntries((["media", "attachment", "call", "deleted", "system"] as Kind[])
    .map(k => [k, records.filter(r => r.kind === k).length])) as Record<Exclude<Kind, "text">, number>

  const prequel = period(pre, all, pre[0]?.day ?? OFFICIAL, "2025-09-09")
  const lastStretch = pre.filter(t => t.day >= "2025-09-01")
  const relationship = period(rel, all, OFFICIAL, END)

  // Emoji ranking over the relationship, skin tones folded together.
  const emojiRows = rel.flatMap(r => (r.text.match(EMOJI) ?? []).map(e => ({ e: baseEmoji(e), s: r.sender })))
  const emojis = tally(emojiRows.map(x => x.e)).slice(0, 8).map(([emoji, count]) => ({
    emoji, count, ...pair(p => emojiRows.filter(x => x.e === emoji && x.s === p).length),
  }))
  const tomatoRows = rel.filter(r => r.text.includes("🍅"))
  const tomatoes = pair(p => emojiRows.filter(x => x.e === "🍅" && x.s === p).length)
  const tomatoMonths = tally(tomatoRows.flatMap(r => Array((r.text.match(/🍅/gu) ?? []).length).fill(r.day.slice(0, 7)) as string[]))

  const laughs = pair(p => rel.filter(r => r.sender === p).reduce((n, r) => n + (r.text.match(/😂/gu)?.length ?? 0), 0))
  const laughMessages = pair(p => rel.filter(r => r.sender === p && r.text.includes("😂")).length)

  // Signature words use the whole archive, prequel included.
  const signatures = SIGNATURES.map(({ label, re }) => {
    const hits = all.filter(r => re.test(r.text))
    const counts = pair(p => hits.filter(r => r.sender === p).length)
    const owner: Person = counts.Hassana >= counts.Assad ? "Hassana" : "Assad"
    return { label, owner, count: counts[owner], other: counts[owner === "Hassana" ? "Assad" : "Hassana"], total: hits.length }
  }).filter(s => s.total >= 50 && s.count / s.total >= 0.85).sort((a, b) => b.count / b.total - a.count / a.total || b.total - a.total)

  const firstOf = (re: RegExp, rows = all) => { const t = rows.find(r => re.test(r.text)); return t ? { day: t.day, sender: t.sender } : null }
  const nicknames = {
    richKid: { ...pair(p => rel.filter(r => r.sender === p && RICH_KID.test(r.text)).length), first: firstOf(RICH_KID) },
    old: { ...pair(p => rel.filter(r => r.sender === p && OLD.test(r.text)).length), first: firstOf(OLD) },
  }

  const { found, missing } = matchExchanges(all)
  const disclaimer = found.find(e => e.id === "disclaimer")?.lines.find(l => l.key)?.at
  const loveRows = rel.filter(r => LOVE_YOU.test(r.text))
  const firstILoveYou = all.find(r => /\bi love you\b/i.test(r.text))

  return {
    rulesVersion: RULES_VERSION,
    source: {
      file: "_chat.txt", records: records.length, texts: all.length, excluded,
      firstDay: all[0]?.day ?? "", lastDay: all.at(-1)?.day ?? "",
    },
    archive: { texts: all.length, streak: streak(all.map(t => t.day)), calendarDays: all.length ? dayCount(all[0].day, all.at(-1)!.day) : 0 },
    prequel: { ...prequel, lastStretch: { days: new Set(lastStretch.map(t => t.day)).size, texts: lastStretch.length } },
    relationship,
    busiestEver: tally(all.map(t => t.day)).slice(0, 1).map(([day, count]) => ({ day, count }))[0],
    emojis, tomatoes, tomatoFirst: tomatoRows[0] ? { day: tomatoRows[0].day, sender: tomatoRows[0].sender } : null,
    tomatoPeak: tomatoMonths[0] ? { month: tomatoMonths[0][0], count: tomatoMonths[0][1] } : null,
    laughs, laughMessages,
    notFunny: pair(p => rel.filter(r => r.sender === p && NOT_FUNNY.test(r.text)).length),
    notFunnyAll: pair(p => all.filter(r => r.sender === p && NOT_FUNNY.test(r.text)).length),
    signatures, nicknames,
    habits: habits(rel),
    loveYou: { before: loveRows.filter(r => disclaimer && r.at < disclaimer).length, after: loveRows.filter(r => disclaimer && r.at >= disclaimer).length, total: loveRows.length },
    firstILoveYou: firstILoveYou ? { day: firstILoveYou.day, sender: firstILoveYou.sender } : null,
    exchanges: Object.fromEntries(found.map(e => [e.id, e])) as Record<string, Exchange>,
    missing,
    people: PEOPLE,
  }
}
export type Stats = ReturnType<typeof analyze>
