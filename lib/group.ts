// Group chats: the biggest conversations and who plays which part. All counts
// come from the chat on the device. An AI may later give each conversation a
// short title and a line about what it was about, from a short excerpt.
import type { Msg } from "./whatsapp.ts"
import type { HLine, Per } from "./generic.ts"
import { laughter } from "./laugh.ts"
import { hasSeconds, oneThread } from "./thread.ts"

export type ThreadKind = "debate" | "banter" | "thread"
export type Thread = {
  id: string
  kind: ThreadKind
  day: string
  /** First and last text, ms. */
  from: number
  to: number
  texts: number
  /** How many different people joined in. */
  people: number
  /** Who opened it. */
  starter: number
  /** Texts per person in it. */
  by: Per
  laughs: number
  /** A short stretch where several people talk to each other. */
  lines: HLine[]
  /** AI: a short title and what it was about. */
  title?: string
  summary?: string
}
export type Crew = {
  /** Everyone who sent a text, and those who sent 3 or fewer. */
  members: number
  quiet: number
  /** Biggest conversations, most people first. */
  threads: Thread[]
  /** @-mentions each person received, and sent. */
  tagged: Per
  tags: Per
  /** Texts with a link. */
  links: Per
  /** The last text before the group went quiet for 12+ hours, after a real conversation. */
  enders: Per
  /** Texts right after which 3+ other people jumped in within 10 minutes. */
  sparks: Per
}

const THREAD_GAP = 45 * 60_000
const DISAGREE = /\b(?:you don'?t understand|that'?s not true|not true|that is not|lie|lies|liar|facts?|prove|evidence|nonsense|rubbish|disagree|wrong|stop it|be serious|no be so|abeg|propaganda|tribalis\w*|bias\w*|argument|debate)\b/i

/** WhatsApp writes mentions as @⁨Name⁩ (or @2348012345678). */
const MENTION = /@⁨?([^⁩\n@]{2,40}?)⁩|@(\+?\d{8,15})/g
const key = (s: string) => s.toLowerCase().replace(/^~\s*/, "").replace(/[^\p{L}\p{N}]+/gu, "")

export function findCrew(ms: Msg[], names: string[]): Crew {
  const n = names.length
  const zero = () => Array(n).fill(0) as number[]
  const per = zero(), tagged = zero(), tags = zero(), links = zero(), enders = zero(), sparks = zero()
  const byKey = new Map(names.map((nm, i) => [key(nm), i]))
  for (const m of ms) {
    per[m.who]++
    if (/https?:\/\//i.test(m.text)) links[m.who]++
    let any = false
    for (const x of m.text.matchAll(MENTION)) {
      any = true
      const who = byKey.get(key(x[1] ?? x[2] ?? ""))
      if (who !== undefined && who !== m.who) tagged[who]++
    }
    if (any) tags[m.who]++
  }
  // Sparks: 3+ different people answer within 10 minutes.
  for (let k = 0; k < ms.length; k++) {
    if (ms[k].text.length < 8) continue
    const others = new Set<number>()
    for (let j = k + 1; j < ms.length && ms[j].at - ms[k].at <= 10 * 60_000 && j - k <= 8; j++) if (ms[j].who !== ms[k].who) others.add(ms[j].who)
    if (others.size >= 3) sparks[ms[k].who]++
  }

  // Conversations: runs with no 45-minute gap.
  const runs: [number, number][] = []
  for (let i = 0, s = 0; i < ms.length; i++) if (i === ms.length - 1 || ms[i + 1].at - ms[i].at >= THREAD_GAP) { runs.push([s, i]); s = i + 1 }
  for (const [s, e] of runs) {
    // An ender: the last word in a real conversation (10+ texts, 3+ people), then 12 hours of quiet.
    const next = ms[e + 1]
    if (e - s + 1 >= 10 && (!next || next.at - ms[e].at >= 12 * 3600_000) && new Set(ms.slice(s, e + 1).map(m => m.who)).size >= 3) enders[ms[e].who]++
  }

  const seconds = hasSeconds(ms)
  const threads: Thread[] = []
  for (const [s, e] of runs) {
    const slice = ms.slice(s, e + 1)
    const by = zero()
    for (const m of slice) by[m.who]++
    const people = by.filter(x => x > 0).length
    if (slice.length < 12 || people < 3) continue
    let long = 0, disagree = 0, laughs = 0, questions = 0
    for (const m of slice) {
      if (m.text.length >= 140) long++
      if (DISAGREE.test(m.text)) disagree++
      if (laughter(m.text) > 0) laughs++
      if (/\?\s*$/.test(m.text)) questions++
    }
    // A debate: long, pointed texts and few laughs. Banter: lots of laughing.
    const heat = (long * 1.5 + disagree * 2 + questions * 0.5) / slice.length
    const kind: ThreadKind = laughs / slice.length >= 0.25 ? "banter" : heat >= 0.45 && laughs / slice.length < 0.2 ? "debate" : "thread"
    threads.push({ id: `thread-${s}`, kind, day: ms[s].day, from: ms[s].at, to: ms[e].at, texts: slice.length, people, starter: ms[s].who, by, laughs, lines: excerpt(ms, s, e, seconds) })
  }
  // Biggest first: many people, then many texts. The biggest of each kind come first, so the
  // three shown mix a debate, some banter and a big conversation; then the next biggest.
  const size = (t: Thread) => t.people * Math.log(t.texts)
  threads.sort((a, b) => size(b) - size(a))
  const best: Thread[] = []
  for (const kind of ["debate", "banter", "thread"] as ThreadKind[]) { const t = threads.find(x => x.kind === kind && x.lines.length >= 3); if (t) best.push(t) }
  best.sort((a, b) => size(b) - size(a))
  for (const t of threads) { if (best.length >= 5) break; if (!best.includes(t) && t.lines.length >= 3) best.push(t) }
  return { members: n, quiet: per.filter(x => x > 0 && x <= 3).length, threads: best, tagged, tags, links, enders, sparks }
}

/** The 6-text stretch with the most different speakers and no essays, as one thread where it can be. */
function excerpt(ms: Msg[], s: number, e: number, seconds: boolean): HLine[] {
  let best = s, bestScore = -1
  for (let i = s; i <= Math.max(s, e - 5); i++) {
    const w = ms.slice(i, Math.min(e, i + 5) + 1)
    if (w.some(m => m.text.length > 300)) continue
    const score = new Set(w.map(m => m.who)).size * 2 + w.filter(m => laughter(m.text) > 0).length - (i === s ? 0 : 0.5)
    if (score > bestScore) { bestScore = score; best = i }
  }
  let b = Math.min(e, best + 5)
  while (b > best && ms[b].text.length > 300) b--
  const [a2, b2] = oneThread(ms, best, best, b, seconds)
  const [a, z] = b2 - a2 >= 2 ? [a2, b2] : [best, b]
  return ms.slice(a, z + 1).map((m, i) => ({ who: m.who, text: m.text, at: m.at, key: a + i === best, skipped: 0 }))
}
