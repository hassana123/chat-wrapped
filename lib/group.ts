// Group chats: the biggest conversations and who plays which part. All counts
// come from the chat on the device. An AI may later give each conversation a
// short title and a line about what it was about, from a short excerpt.
import type { Msg } from "./whatsapp.ts"
import type { HLine, Per } from "./generic.ts"
import { laughter } from "./laugh.ts"
import { crossed, hasSeconds, privateQuote, replyLinks, sharesTopic } from "./thread.ts"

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
  /** Texts of theirs that someone else laughed at within the next few texts. */
  funny: Per
  /** Laughing replies they sent to someone else's text. */
  hype: Per
  /** The pairs who answer each other most: back-and-forths within 5 minutes. */
  duos: { a: number; b: number; n: number }[]
  /** A regular (20+ texts) who went quiet longest and came back. */
  comeback: { who: number; days: number; from: string; back: string } | null
  /** Average length of what each person typed, leaving out long pasted announcements (600+ characters). */
  typedLen: number[]
  /** Who sent the most on the busiest day. */
  busiestDay: { day: string; count: number; who: number; n: number } | null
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
  const seconds = hasSeconds(ms)
  const linksByMessage = replyLinks(ms)
  // Attribute laughter only when it links to a text or shares words with the adjacent turn.
  const funny = zero(), hype = zero()
  const laughedAt = new Set<number>()
  for (let k = 0; k < ms.length; k++) {
    const reply = ms[k], previous = ms[k - 1]
    if (!laughter(reply.text)) continue
    const parent = linksByMessage.targets.get(k)
    const linked = parent ?? (previous && !reply.cut && !reply.repliesTo?.length && !crossed(previous, reply, seconds)
      && sharesTopic(previous.text, reply.text) ? k - 1 : undefined)
    if (linked === undefined || reply.who === ms[linked].who || reply.at - ms[linked].at > 10 * 60_000) continue
    hype[reply.who]++
    laughedAt.add(linked)
  }
  for (const i of laughedAt) funny[ms[i].who]++
  // What people typed: long pasted notices (forwarded announcements) don't make someone a "lecturer".
  const typedSum = zero(), typedN = zero()
  for (const m of ms) if (m.text.length < 600) { typedSum[m.who] += m.text.length; typedN[m.who]++ }
  const typedLen = typedSum.map((x, i) => (typedN[i] ? Math.round(x / typedN[i]) : 0))
  // Duos: one person answers the other. A real reply link decides it when the export has one;
  // otherwise the next text from someone else within 5 minutes counts (unless it replies to something else).
  const pairs = new Map<string, number>()
  for (let k = 1; k < ms.length; k++) {
    const parent = linksByMessage.targets.get(k)
    const prev = parent ?? (ms[k].repliesTo?.length ? undefined : k - 1)
    if (prev === undefined) continue
    const a = ms[prev].who, b = ms[k].who
    if (a === b || (parent === undefined && ms[k].at - ms[prev].at > 5 * 60_000)) continue
    const key2 = a < b ? `${a}-${b}` : `${b}-${a}`
    pairs.set(key2, (pairs.get(key2) ?? 0) + 1)
  }
  const duos = [...pairs].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k2, c]) => { const [a, b] = k2.split("-").map(Number); return { a, b, n: c } })
  // Comeback: the longest silence between two texts from someone with 20+ texts.
  let comeback: Crew["comeback"] = null
  const lastAt = new Map<number, number>()
  for (const m of ms) {
    const prev = lastAt.get(m.who)
    if (prev !== undefined && per[m.who] >= 20) {
      const days = Math.floor((m.at - prev) / 864e5)
      if (days >= 21 && (!comeback || days > comeback.days)) comeback = { who: m.who, days, from: new Date(prev).toISOString().slice(0, 10), back: m.day }
    }
    lastAt.set(m.who, m.at)
  }
  // The busiest day, and its loudest voice.
  const byDay = new Map<string, number[]>()
  for (const m of ms) { const v = byDay.get(m.day) ?? zero(); v[m.who]++; byDay.set(m.day, v) }
  let busiestDay: Crew["busiestDay"] = null
  for (const [day, v] of byDay) {
    const count = v.reduce((a, b) => a + b, 0)
    if (!busiestDay || count > busiestDay.count) { const who = v.indexOf(Math.max(...v)); busiestDay = { day, count, who, n: v[who] } }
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
    threads.push({ id: `thread-${s}`, kind, day: ms[s].day, from: ms[s].at, to: ms[e].at, texts: slice.length, people, starter: ms[s].who, by, laughs, lines: excerpt(ms, s, e, seconds, linksByMessage) })
  }
  // Biggest first: many people, then many texts. The biggest of each kind come first, so the
  // three shown mix a debate, some banter and a big conversation; then the next biggest.
  const size = (t: Thread) => t.people * Math.log(t.texts)
  threads.sort((a, b) => size(b) - size(a))
  const best: Thread[] = []
  for (const kind of ["debate", "banter", "thread"] as ThreadKind[]) { const t = threads.find(x => x.kind === kind); if (t) best.push(t) }
  best.sort((a, b) => size(b) - size(a))
  for (const t of threads) { if (best.length >= 5) break; if (!best.includes(t)) best.push(t) }
  return { members: n, quiet: per.filter(x => x > 0 && x <= 3).length, threads: best, tagged, tags, links, enders, sparks, funny, hype, duos, comeback, busiestDay, typedLen }
}

/** The 6-text stretch with the most different speakers and no essays, as one thread where it can be. */
function excerpt(ms: Msg[], s: number, e: number, seconds: boolean, links: ReturnType<typeof replyLinks>): HLine[] {
  let best: number[] = [], score = 0
  for (let i = s; i < e; i++) {
    if (ms[i].text.length > 300 || privateQuote(ms[i].text)) continue
    const chosen = [i]
    for (let j = i + 1; j <= Math.min(e, i + 8); j++) {
      const parent = links.targets.get(j)
      if (ms[j].text.length > 300 || privateQuote(ms[j].text)) continue
      if (parent !== undefined && chosen.includes(parent)) chosen.push(j)
      else if (j === chosen.at(-1)! + 1 && !ms[j].cut && !ms[j].repliesTo?.length
        && ms[j].at - ms[j - 1].at <= 10 * 60_000 && !crossed(ms[j - 1], ms[j], seconds)
        && sharesTopic(ms[j - 1].text, ms[j].text, 2)) chosen.push(j)
      if (chosen.length >= 6) break
    }
    const people = new Set(chosen.map(j => ms[j].who)).size
    const rank = people * 2 + chosen.length
    if (people >= 2 && chosen.length >= 3 && rank > score) { best = chosen; score = rank }
  }
  return best.map((j, i) => ({ who: ms[j].who, text: ms[j].text, at: ms[j].at, key: i === 0, skipped: i ? j - best[i - 1] - 1 : 0 }))
}
