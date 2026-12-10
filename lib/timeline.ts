import type { Stats } from "./analyze.ts"
import { fmt, type Memory } from "./story.ts"

export type TimelineItem = { date: string; title: string; detail?: string; src: "Chat" | "Memory"; photo?: string }
const quote = (s: Stats, id: string) => s.exchanges[id]?.lines.find(l => l.key)?.text.split("\n")[0]

/** Milestones that are either in the chat (via verified exchanges or stats) or saved as Supabase memories. */
export function timelineItems(s: Stats, memories: Memory[]): TimelineItem[] {
  const x = s.exchanges
  const items: TimelineItem[] = [
    { date: s.source.firstDay, title: "The first message this export remembers", detail: x.origin ? `“${x.origin.lines[0].text}”` : undefined, src: "Chat" },
    { date: s.busiestEver.day, title: `Busiest day ever: ${fmt(s.busiestEver.count)} texts`, src: "Chat" },
  ]
  if (x.yes) items.push({ date: x.yes.date, title: "Official", detail: `“${x.yes.lines[0].text}”`, src: "Chat" })
  if (x.monthiversary) items.push({ date: x.monthiversary.date, title: "One month", detail: "“Thank you for always meeting me halfway”", src: "Chat" })
  if (s.firstILoveYou) items.push({ date: s.firstILoveYou.day, title: "Her birthday, and the first “I love you” in the chat", src: "Chat" })
  if (x.disclaimer) items.push({ date: x.disclaimer.date, title: "The “I love you” disclaimer", src: "Chat" })
  if (x["one-year"]) items.push({ date: x["one-year"].date, title: "One year", detail: `“${quote(s, "one-year")}”`, src: "Chat" })
  if (x.today) items.push({ date: x.today.date, title: "“are we doing end of year relationship feedback/ wrapped?”", src: "Chat" })
  for (const m of memories) {
    const body = m.description.split("\n").slice(1).join(" ").replace(/\s+/g, " ").trim()
    items.push({ date: m.date, title: m.title, detail: body.length > 150 ? body.slice(0, 150).replace(/\s+\S*$/, "") + "…" : body || undefined, src: "Memory", photo: m.photos[0] })
  }
  return items.sort((a, b) => a.date.localeCompare(b.date))
}
