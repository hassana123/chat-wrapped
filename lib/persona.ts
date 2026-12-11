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
  const ranked = habits.filter(h => h.score >= 0.8).sort((a, b) => b.score - a.score).slice(0, max)
  if (!ranked.length) return [{ id: "steady", name: "Steady Texters", emoji: "💬", why: `${we[0].toUpperCase() + we.slice(1)} texted on ${s.active} of ${s.days} days.` }]
  return ranked.map(({ id, name, emoji, why }) => ({ id, name, emoji, why }))
}

/** The main one. */
export function persona(r: Recap): Persona {
  return personas(r, 1)[0]
}
