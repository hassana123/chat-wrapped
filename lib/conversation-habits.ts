import type { Msg } from "./whatsapp.ts"

export function conversationHabits(messages: Msg[], people: number) {
  const starts = Array<number>(people).fill(0), ends = Array<number>(people).fill(0)
  const revivals = Array<number>(people).fill(0), goodnights = Array<number>(people).fill(0)
  const months = new Map<string, { texts: number; chars: number; active: number }>()
  let longest: { who: number; day: string; chars: number } | null = null
  let lastDay = "", lastGoodnight = ""
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i], previous = messages[i - 1], next = messages[i + 1]
    if (!previous || m.at - previous.at >= 6 * 36e5) starts[m.who]++
    if (next && next.at - m.at >= 6 * 36e5) ends[m.who]++
    if (previous && m.at - previous.at >= 24 * 36e5) revivals[m.who]++
    const night = new Date(m.at - 4 * 36e5).toISOString().slice(0, 10)
    if ((m.hour >= 19 || m.hour < 4) && night !== lastGoodnight && /^(?:good\s*night|sleep well|sweet dreams|bonne nuit|buenas noches)\b/iu.test(m.text)) {
      goodnights[m.who]++
      lastGoodnight = night
    }
    const key = m.day.slice(0, 7)
    const month = months.get(key) ?? { texts: 0, chars: 0, active: 0 }
    month.texts++
    month.chars += m.text.length
    if (m.day !== lastDay) month.active++
    lastDay = m.day
    months.set(key, month)
    if (!longest || m.text.length > longest.chars) longest = { who: m.who, day: m.day, chars: m.text.length }
  }
  return { starts, ends, revivals, goodnights, longest, months: [...months].map(([month, v]) => ({
    month, perActiveDay: Math.round(v.texts / v.active), avgChars: Math.round(v.chars / v.texts),
  })) }
}
