// Made-up numbers for the landing page's previews. Nothing here comes from a real chat.
import type { CardData } from "@/lib/card"

const months = [820, 910, 1040, 980, 1210, 1390, 1180, 1320, 1510, 1260, 1090, 1430]
export const SAMPLE: CardData = {
  title: "Tobi & Kemi", names: "", year: "2026",
  persona: { id: "comedy", name: "Comedy Club", emoji: "🎭", why: "Laughter showed up in 31% of texts, far above most chats." },
  personalities: [
    { id: "comedy", name: "Comedy Club", emoji: "🎭", why: "Laughter showed up in 31% of texts, far above most chats." },
    { id: "night", name: "The Night Shift", emoji: "🌙", why: "14% of texts were sent between midnight and 4 AM." },
    { id: "emoji", name: "Fluent in Emoji", emoji: "🫶", why: "1.1 emojis per text on average." },
  ],
  texts: months.reduce((a, b) => a + b, 0), months, streak: 142, peakMonth: "September", peakDay: "Friday", emoji: "😂", laughs: 3412,
  people: [{ name: "Kemi", pct: 54 }, { name: "Tobi", pct: 46 }],
  topics: [{ name: "Food & plans", pct: 31 }, { name: "Work stress", pct: 22 }, { name: "Shows", pct: 14 }],
  daily: Array.from({ length: 365 }, (_, i) => Math.max(0, Math.round(18 + 16 * Math.sin(i / 9) + 9 * Math.cos(i / 3.7) + (i % 7 === 5 ? 12 : 0)))),
  cast: [
    { emoji: "👑", role: "The Main Character", name: "Ada", why: "Sent 24% of all the group’s texts." },
    { emoji: "🤡", role: "The Class Clown", name: "Chi", why: "38% of their texts got someone laughing." },
    { emoji: "📣", role: "The Hype Man", name: "Bayo", why: "Laughed at someone else’s text 212 times." },
    { emoji: "🎙️", role: "The Senator", name: "Dele", why: "96 texts in the group’s biggest debates." },
    { emoji: "🦉", role: "The Night Owl", name: "Efe", why: "88 texts between midnight and 4 AM." },
    { emoji: "📰", role: "The News Desk", name: "Femi", why: "Shared 41 links: forms, news, flyers and more." },
  ],
  versus: [
    { label: "Texts", a: 8420, b: 7010 }, { label: "Laughs", a: 1710, b: 1702 }, { label: "Started the chat", a: 204, b: 131 },
    { label: "After midnight", a: 388, b: 902 }, { label: "Emojis", a: 2100, b: 5400 }, { label: "Typical reply", a: 2.1, b: 4.8, unit: "min", lower: true },
  ],
  pair: ["Tobi", "Kemi"],
  records: [
    { label: "Busiest day", value: "412", detail: "texts on 14 Feb 2026" },
    { label: "Longest streak", value: "142 days", detail: "3 Mar 2026 – 22 Jul 2026" },
    { label: "Longest silence", value: "3 days", detail: "from 9 Nov 2026" },
    { label: "Rush hour", value: "9 PM", detail: "1,204 texts in that hour, all year" },
    { label: "Most-used emoji", value: "😂", detail: "3,412 times" },
  ],
}
