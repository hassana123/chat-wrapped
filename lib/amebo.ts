// Gist (gossip; internally "amebo"): stretches of chat where the two talk about someone else.
// Found from the texts with simple cues; the optional AI step then keeps only
// the stretches that really are gossip and names who it was about.
import type { Msg } from "./whatsapp.ts"
import { hasSeconds, oneThread } from "./thread.ts"

type Two = number[]
export type AmeboLine = { who: number; text: string; at: number; key: boolean; skipped: number }
export type AmeboExcerpt = { id: string; date: string; lines: AmeboLine[]; about?: string }
export type Amebo = { sessions: number; messages: number; starters: Two; busiest: { day: string; count: number } | null; excerpts: AmeboExcerpt[] }

// Phrases people use when they're passing on news about someone.
export const GOSSIP = /\b(?:did you (?:hear|see)|have you (?:heard|seen)|guess what|gist|the tea\b|spill|amebo|gossip|(?:she|he|they) (?:said|told|says|claim(?:s|ed)?)|i (?:heard|hear) (?:that|she|he|they)|apparently|allegedly|rumou?r|can you imagine|imagine (?:she|he|they)|why would (?:she|he|they)|who does (?:she|he) think|her (?:boyfriend|husband|man|ex)|his (?:girlfriend|wife|babe|ex)|(?:that|this) (?:girl|guy|babe|woman|man|boy|lady)|na wa for (?:her|him|them)|shameless|audacity|wahala)\b/i
const THIRD = /\b(?:she|her|he|him|they|them)\b/gi
const GAP = 10 * 6e4
const MAX = 280

export function findAmebo(ms: Msg[], max = 8, people = 2): Amebo {
  // Conversation stretches: texts no more than 10 minutes apart, never across removed media.
  const stretches: [number, number][] = []
  let a = 0
  for (let i = 1; i <= ms.length; i++) if (i === ms.length || ms[i].at - ms[i - 1].at > GAP || ms[i].cut) { stretches.push([a, i - 1]); a = i }
  const found: { a: number; b: number; first: number; score: number }[] = []
  for (const [s, e] of stretches) {
    if (e - s < 5) continue
    let cues = 0, score = 0, first = -1
    for (let i = s; i <= e; i++) {
      const cue = GOSSIP.test(ms[i].text)
      if (cue) { cues++; if (first < 0) first = i }
      score += (cue ? 2 : 0) + Math.min(2, (ms[i].text.match(THIRD)?.length ?? 0) * 0.5)
    }
    if (cues >= 2) found.push({ a: s, b: e, first, score: score / Math.sqrt(e - s + 1) })
  }
  const count = ms.reduce((n, m) => Math.max(n, m.who + 1), people)
  const starters: Two = Array(count).fill(0)
  const days = new Map<string, number>()
  for (const f of found) { starters[ms[f.first].who]++; days.set(ms[f.a].day, (days.get(ms[f.a].day) ?? 0) + f.b - f.a + 1) }
  const busiest = [...days].sort((x, y) => y[1] - x[1])[0]
  const seconds = hasSeconds(ms)
  const excerpts = [...found].sort((x, y) => y.score - x.score).slice(0, max).flatMap(f => {
    // A little before the first piece of news (what set it off), up to 8 texts, as one thread.
    // An essay ends the excerpt rather than being skipped: a gap would make the next reply look
    // like it answers the wrong text.
    if (ms[f.first].text.length > MAX) return []
    let a = f.first, b = f.first
    while (a > Math.max(f.a, f.first - 2) && ms[a - 1].text.length <= MAX) a--
    while (b < f.b && b - a < 7 && ms[b + 1].text.length <= MAX) b++
    ;[a, b] = oneThread(ms, a, f.first, b, seconds)
    const lines: AmeboLine[] = ms.slice(a, b + 1).map((m, j) => ({ who: m.who, text: m.text, at: m.at, key: a + j === f.first, skipped: 0 }))
    return lines.length >= 4 && new Set(lines.map(l => l.who)).size >= 2 ? [{ id: `amebo-${f.first}`, date: ms[f.first].day, lines }] : []
  })
  return { sessions: found.length, messages: found.reduce((n, f) => n + f.b - f.a + 1, 0), starters, busiest: busiest ? { day: busiest[0], count: busiest[1] } : null, excerpts }
}
