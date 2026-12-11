// "Meet the cast": a funny role for each active member of a group chat, from
// their own numbers. Each role goes to the member who stands out most at it
// compared with the rest of the regulars, one role per person, and every role
// comes with the count behind it.
import type { Recap } from "./generic.ts"

export type CastRole = { who: number; role: string; emoji: string; why: string }

type Def = { id: string; role: string; emoji: string; value: (i: number) => number; rate?: boolean; min: number; why: (i: number) => string }

const fmt = (n: number) => new Intl.NumberFormat("en-GB").format(n)
const pct = (x: number) => `${Math.round(x * 100)}%`

/** Share of each person's texts that got a laugh, in %, for people with 30+ texts (0 otherwise). The "funniest" slide uses it too. */
export function laughRate(r: Recap): number[] {
  const cr = r.crew
  return r.stats.per.map((n, i) => (cr && n >= 30 ? Math.round((cr.funny[i] / n) * 100) : 0))
}
/** Whether the top value clearly beats the runner-up, so a "winner" isn't a coin toss. */
export const hasLead = (v: number[], ratio = 1.1) => {
  const s = [...v].sort((a, b) => b - a)
  return s[0] > 0 && (!(s[1] > 0) || s[0] >= s[1] * ratio)
}
const best = (v: number[]) => v.reduce((b, x, i) => (x > v[b] ? i : b), 0)

export function findCast(r: Recap, max = 8): CastRole[] {
  const s = r.stats, cr = r.crew
  if (r.names.length <= 2 || !cr) return []
  const total = s.texts || 1
  // The regulars: 20+ texts (or 1% of the chat), busiest first.
  let members = s.per.map((n, i) => i).filter(i => s.per[i] >= Math.max(20, total * 0.01)).sort((a, b) => s.per[b] - s.per[a]).slice(0, max)
  if (members.length < 3) return []
  const per = (i: number) => Math.max(1, s.per[i])
  const debateTexts = s.per.map((_, i) => cr.threads.filter(t => t.kind === "debate").reduce((a, t) => a + (t.by[i] ?? 0), 0))
  const defs: Def[] = [
    { id: "clown", role: "The Class Clown", emoji: "🤡", value: i => cr.funny[i] / per(i), rate: true, min: 5, why: i => `${pct(cr.funny[i] / per(i))} of their texts got someone laughing.` },
    { id: "hype", role: "The Hype Man", emoji: "📣", value: i => cr.hype[i] / per(i), rate: true, min: 5, why: i => `Laughed at someone else’s text ${fmt(cr.hype[i])} times.` },
    { id: "debate", role: "The Senator", emoji: "🎙️", value: i => debateTexts[i] / per(i), rate: true, min: 5, why: i => `${fmt(debateTexts[i])} texts in the group’s biggest debates.` },
    { id: "spark", role: "The Instigator", emoji: "🧨", value: i => cr.sparks[i] / per(i), rate: true, min: 5, why: i => `${fmt(cr.sparks[i])} times, three or more people jumped in right after them.` },
    { id: "news", role: "The News Desk", emoji: "📰", value: i => cr.links[i] / per(i), rate: true, min: 3, why: i => `Shared ${fmt(cr.links[i])} links: forms, news, flyers and more.` },
    { id: "celeb", role: "The Celebrity", emoji: "🌟", value: i => cr.tagged[i], min: 5, why: i => `Got @-mentioned ${fmt(cr.tagged[i])} times.` },
    { id: "summoner", role: "The Summoner", emoji: "🔔", value: i => cr.tags[i] / per(i), rate: true, min: 5, why: i => `Tagged people in ${fmt(cr.tags[i])} texts.` },
    { id: "night", role: "The Night Owl", emoji: "🦉", value: i => s.night[i] / per(i), rate: true, min: 5, why: i => `${fmt(s.night[i])} texts between midnight and 4 AM.` },
    { id: "early", role: "The Early Bird", emoji: "🐓", value: i => s.early[i] / per(i), rate: true, min: 5, why: i => `${fmt(s.early[i])} texts between 5 and 7 AM.` },
    { id: "essay", role: "The Lecturer", emoji: "📜", value: i => cr.typedLen[i], min: 1, why: i => `Averages ${fmt(cr.typedLen[i])} characters a text (pasted notices left out).` },
    { id: "questions", role: "The Interviewer", emoji: "🕵️", value: i => s.questions[i] / per(i), rate: true, min: 5, why: i => `${fmt(s.questions[i])} texts were questions.` },
    { id: "starter", role: "The Alarm Clock", emoji: "⏰", value: i => s.starters[i] / per(i), rate: true, min: 4, why: i => `Woke the chat up ${fmt(s.starters[i])} times after six quiet hours.` },
    { id: "ender", role: "The Mic Dropper", emoji: "🎤", value: i => cr.enders[i], min: 4, why: i => `Had the last word before twelve hours of silence ${fmt(cr.enders[i])} times.` },
    { id: "emoji", role: "The Emoji Artist", emoji: "🎨", value: i => s.emojiTotal[i] / per(i), rate: true, min: 10, why: i => `${fmt(s.emojiTotal[i])} emojis, about ${(s.emojiTotal[i] / per(i)).toFixed(1)} a text.` },
    { id: "double", role: "The Double Texter", emoji: "✌️", value: i => s.doubles[i] / per(i), rate: true, min: 4, why: i => `Texted again after 30+ silent minutes ${fmt(s.doubles[i])} times.` },
  ]
  // How far each member stands out: their value against the regulars' average.
  const cands: { i: number; d: Def; score: number }[] = []
  for (const d of defs) {
    const vals = members.map(i => d.value(i))
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    if (mean <= 0) continue
    for (const i of members) {
      const raw = d.rate ? Math.round(d.value(i) * per(i)) : d.value(i)
      if (raw < d.min) continue
      const score = d.value(i) / mean
      if (score >= 1.3) cands.push({ i, d, score })
    }
  }
  const out: CastRole[] = []
  const busy = new Set<number>(), used = new Set<string>()
  // The top talker is the Main Character when they clearly lead.
  const [first, second] = members
  if (s.per[first] >= 1.4 * s.per[second]) { out.push({ who: first, role: "The Main Character", emoji: "👑", why: `Sent ${pct(s.per[first] / total)} of all the group’s texts.` }); busy.add(first) }
  if (cr.comeback && members.includes(cr.comeback.who) && !busy.has(cr.comeback.who)) {
    out.push({ who: cr.comeback.who, role: "The Ghost", emoji: "👻", why: `Vanished for ${fmt(cr.comeback.days)} days, then came back.` }); busy.add(cr.comeback.who)
  }
  // The clown and the hype man are whoever the "funniest" and "who laughs most" slides named,
  // so the deck never contradicts itself. If that person already has a role, the role is skipped.
  const rate = laughRate(r)
  const named: [string, number, CastRole["role"], string, string][] = [
    ["clown", best(rate), "The Class Clown", "🤡", `${rate[best(rate)]}% of their texts got someone laughing.`],
    ["hype", best(cr.hype), "The Hype Man", "📣", `Laughed at someone else’s text ${fmt(cr.hype[best(cr.hype)])} times.`],
  ]
  for (const [id, i, role, emoji, why] of named) {
    used.add(id)
    // The funniest person joins the cast even if they're not among the busiest (they have 30+ texts).
    if (id === "clown" && rate[i] > 0 && !members.includes(i)) members.push(i)
    if (!hasLead(id === "clown" ? rate : cr.hype)) continue // a thin lead isn't a title
    if ((id === "clown" ? rate[i] : cr.hype[i]) > 0 && members.includes(i) && !busy.has(i)) { out.push({ who: i, role, emoji, why }); busy.add(i) }
  }
  for (const c of cands.sort((a, b) => b.score - a.score)) {
    if (busy.has(c.i) || used.has(c.d.id)) continue
    out.push({ who: c.i, role: c.d.role, emoji: c.d.emoji, why: c.d.why(c.i) })
    busy.add(c.i); used.add(c.d.id)
  }
  for (const i of members) if (!busy.has(i)) out.push({ who: i, role: "The Regular", emoji: "🪑", why: `${fmt(s.per[i])} texts, always around.` })
  return members.map(i => out.find(o => o.who === i)!)
}
