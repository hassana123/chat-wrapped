// The chat's personality, from its own numbers: whichever habit stands out most
// against a typical chat. The reason quotes the number, so it can be checked.
import type { Recap } from "./generic.ts"

export type Persona = { id: string; name: string; emoji: string; why: string }

const pct = (x: number) => `${Math.round(x * 100)}%`

/** The chat's personalities, strongest first (up to `max`): each is a habit that clearly stands out, with its real number. */
export function personas(r: Recap, max = 3): Persona[] {
  const s = r.stats, n = Math.max(1, s.texts), group = r.names.length > 2
  const total = (v: number[]) => v.reduce((a, b) => a + b, 0)
  const we = group ? "this group" : "you two"
  const debates = r.crew?.threads.filter(t => t.kind === "debate").length ?? 0
  const replies = s.replyMins.filter(x => x > 0)
  const reply = replies.length ? Math.min(...replies) : 0
  // Each habit: how strong it is here, against a level a typical chat rarely passes (score 1 = that level).
  const habits: (Persona & { score: number })[] = [
    { id: "comedy", name: "Comedy Club", emoji: "😂", score: total(s.laughs) / n / 0.12, why: `${pct(total(s.laughs) / n)} of all texts were laughing.` },
    { id: "night", name: "The Night Shift", emoji: "🌙", score: total(s.night) / n / 0.12, why: `${pct(total(s.night) / n)} of texts were sent between midnight and 4 AM.` },
    { id: "early", name: "Early Birds", emoji: "🌅", score: total(s.early) / n / 0.06, why: `${pct(total(s.early) / n)} of texts were sent between 5 and 7 AM.` },
    { id: "essay", name: "The Essay Society", emoji: "📜", score: (total(s.avgLen.map((x, i) => x * s.per[i])) / n) / 90, why: `The average text ran to ${Math.round(total(s.avgLen.map((x, i) => x * s.per[i])) / n)} characters.` },
    { id: "rapid", name: "Rapid Fire", emoji: "⚡", score: reply > 0 ? 1.2 / reply : 0, why: `A typical reply came within ${reply} ${reply === 1 ? "minute" : "minutes"}.` },
    { id: "emoji", name: "Fluent in Emoji", emoji: "🫶", score: total(s.emojiTotal) / n / 0.6, why: `${(total(s.emojiTotal) / n).toFixed(1)} emojis per text on average.` },
    { id: "questions", name: "The Inquisition", emoji: "❓", score: total(s.questions) / n / 0.25, why: `${pct(total(s.questions) / n)} of texts asked something.` },
    { id: "yap", name: "Professional Yappers", emoji: "🗣️", score: s.perDay / (group ? 120 : 100), why: `About ${s.perDay} texts a day, every day.` },
    { id: "debate", name: "The Debate Club", emoji: "🔥", score: group ? debates / 2 : 0, why: `${debates} full-blown debates, each with three or more people.` },
  ]
  const num = (x: number) => new Intl.NumberFormat("en-GB").format(x)
  const hourShare = (from: number, to: number) => s.hours.slice(from, to).reduce((x, y) => x + y, 0) / n
  const weekend = ((s.weekdays[0] ?? 0) + (s.weekdays[6] ?? 0)) / n
  const loves = total(s.loveYou), doubles = total(s.doubles)
  const slow = s.replyMins.filter(x => x > 0)
  const slowAvg = slow.length ? slow.reduce((x, y) => x + y, 0) / slow.length : 0
  const avgLen = Math.round(total(s.avgLen.map((x, i) => x * s.per[i])) / n)
  habits.push(
    { id: "weekend", name: "Weekend Warriors", emoji: "🎉", score: weekend / 0.40, why: `${pct(weekend)} of texts were sent on a Saturday or Sunday.` },
    { id: "office", name: "Nine-to-Five Chatters", emoji: "🧑‍💼", score: hourShare(9, 17) / 0.55, why: `${pct(hourShare(9, 17))} of texts were sent between 9 AM and 5 PM.` },
    { id: "lunch", name: "Lunch Break Legends", emoji: "🥪", score: hourShare(12, 14) / 0.2, why: `${pct(hourShare(12, 14))} of texts landed between noon and 2 PM.` },
    { id: "love", name: "The Lovebirds", emoji: "💕", score: loves >= 5 ? loves / n / 0.004 : 0, why: `“I love you” came up ${num(loves)} times.` },
    { id: "double", name: "The Double Texters", emoji: "📲", score: doubles / n / 0.03, why: `${num(doubles)} times someone texted again after 30+ minutes of their own silence.` },
    { id: "slow", name: "Slow and Steady", emoji: "🐢", score: slowAvg / 30, why: `A typical reply took about ${Math.round(slowAvg)} minutes.` },
    { id: "short", name: "Short and Sweet", emoji: "🍬", score: n >= 200 && avgLen > 0 ? 28 / avgLen : 0, why: `The average text was just ${avgLen} characters.` },
    { id: "binge", name: "The Binge Chatters", emoji: "🏃", score: s.busiest.count / Math.max(50, s.perDay * 5), why: `${num(s.busiest.count)} texts on the busiest day alone.` },
    { id: "streak", name: "Never Miss a Day", emoji: "🔥", score: s.streak.days / 45, why: `${num(s.streak.days)} days in a row with at least one text.` },
    { id: "jokes", name: "The Inside Joke Factory", emoji: "🃏", score: (r.running?.length ?? 0) / 4, why: `${r.running?.length ?? 0} running jokes keep coming back.` },
    { id: "gist", name: "The Gist Club", emoji: "🍵", score: (r.amebo?.sessions ?? 0) / 8, why: `${num(r.amebo?.sessions ?? 0)} times you sat down to talk about other people.` },
    { id: "comeback", name: "The Comeback Crew", emoji: "🧟", score: group && r.crew?.comeback ? r.crew.comeback.days / 150 : 0, why: `Someone came back after ${num(r.crew?.comeback?.days ?? 0)} days of silence.` },
    { id: "village", name: "The Whole Village", emoji: "🏘️", score: group ? r.names.length / 12 : 0, why: `${r.names.length} people in one chat.` },
  )
  // What they talk about most: a personality per topic, from the share of conversations it takes.
  const TOPIC_PERSONA: Record<string, [string, string, string]> = {
    food: ["The Foodie Club", "🍲", "food"], money: ["Money Talks", "💸", "money"], work: ["The Hustle Chat", "💼", "work"], school: ["The Study Group", "📚", "school"],
    plans: ["The Plan Makers", "🗓️", "plans and going out"], travel: ["Frequent Flyers", "✈️", "travel and getting around"], health: ["The Wellness Check", "🩺", "health"],
    tech: ["Tech Support", "💻", "tech and building things"], faith: ["The Faith Circle", "🙏", "faith"], screen: ["The Watch Party", "🎬", "shows, music and games"],
    style: ["The Shopping Spree", "🛍️", "shopping and style"], home: ["Home Affairs", "🏠", "home and chores"], family: ["Family Matters", "👨‍👩‍👧", "family"],
  }
  for (const t of r.topics?.list ?? []) {
    const p = TOPIC_PERSONA[t.id.replace(/^topic-/, "")]
    const share = r.topics!.convos ? t.convos / r.topics!.convos : 0
    if (p) habits.push({ id: t.id, name: p[0], emoji: p[1], score: share / 0.3, why: `${pct(share)} of conversations were about ${p[2]}.` })
  }
  const ranked = habits.filter(h => h.score >= 0.8).sort((a, b) => b.score - a.score).slice(0, max)
  if (!ranked.length) return [{ id: "steady", name: "Steady Texters", emoji: "💬", why: `${we[0].toUpperCase() + we.slice(1)} texted on ${s.active} of ${s.days} days.` }]
  return ranked.map(({ id, name, emoji, why }) => ({ id, name, emoji, why }))
}

/** The main one. */
export function persona(r: Recap): Persona {
  return personas(r, 1)[0]
}
