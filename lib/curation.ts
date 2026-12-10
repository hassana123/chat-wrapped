// Hand-picked exchanges. Each line is a fragment of a real message; at runtime
// the analyser finds the full message in _chat.txt (same sender, in order,
// starting on `date`, within 24 hours). Any exchange that can't be found in
// full is dropped and reported, never approximated.

import type { Person } from "./chat.ts"

export type LineSpec = { s: Person; has: string; key?: boolean }
export type ExchangeSpec = { id: string; date: string; title: string; note?: string; lines: LineSpec[] }

const H = "Hassana" as const
const A = "Assad" as const

export const EXCHANGES: ExchangeSpec[] = [
  {
    id: "origin", date: "2025-06-28", title: "The earliest message this export remembers",
    note: "Hassana had just moved phones. Her old chats were gone.",
    lines: [
      { s: A, has: "So whats my first message to you on this phone" },
      { s: A, has: "Noooo please" },
      { s: A, has: "Delete it, i want to start again" },
      { s: H, has: "No I am not deleting it" },
      { s: A, has: "I cant be telling my kids" },
      { s: H, has: "You entered my dm for the very first Time with a gif" },
      { s: H, has: "twisted Margret" },
      { s: A, has: "practically forced the number from her hand at gun point", key: true },
    ],
  },
  {
    id: "yes", date: "2025-09-10", title: "The night it became official",
    lines: [
      { s: H, has: "I said Yes 5 times" },
      { s: A, has: "This is the happiest ive been all year", key: true },
      { s: A, has: "I am just grinning like a fool" },
    ],
  },
  {
    id: "status", date: "2025-09-10", title: "What she really thought at first",
    lines: [
      { s: H, has: "just another status viewer in my contact list", key: true },
      { s: A, has: "So when did it change" },
      { s: H, has: "pin point the when" },
    ],
  },
  {
    id: "girlfriend", date: "2025-09-10", title: "Later that night",
    lines: [
      { s: H, has: "So am I like your girlfriend now?" },
      { s: A, has: "Yes and it’s only going up from here on out", key: true },
      { s: H, has: "sleeping like The only girl in Assad’s world" },
      { s: H, has: "Good night Boyfriend" },
    ],
  },
  {
    id: "rich-kid", date: "2026-07-14", title: "Rich kid, defined",
    lines: [
      { s: A, has: "Made rice" },
      { s: H, has: "Rich kid" },
      { s: A, has: "rich kid no dey cook", key: true },
      { s: A, has: "they order from oasis" },
    ],
  },
  {
    id: "old", date: "2025-09-13", title: "The day she found out his age",
    lines: [
      { s: H, has: "I up stalking you" },
      { s: H, has: "And now I know your age" },
      { s: H, has: "My boyfriend is an old man" },
      { s: H, has: "My Ancient of days", key: true },
    ],
  },
  {
    id: "unfunny", date: "2026-03-24", title: "Season 1, Episode: unfunny",
    lines: [
      { s: H, has: "Says the unfunny one" },
      { s: H, has: "the one with the unfunny jokes", key: true },
      { s: A, has: "nice one" },
      { s: A, has: "Youre on a roll today" },
    ],
  },
  {
    id: "seven-years", date: "2026-04-10", title: "Seven months in",
    lines: [
      { s: A, has: "Happy 7 years anniversary baby" },
      { s: H, has: "Didn’t know that it has been that long" },
      { s: A, has: "feels like 7 months though", key: true },
    ],
  },
  {
    id: "patient-dog", date: "2025-08-27", title: "A proverb, revised",
    lines: [
      { s: H, has: "the patient dog eats the fastest bone" },
      { s: A, has: "patient dog dies of hunger", key: true },
      { s: A, has: "i will be patient" },
    ],
  },
  {
    id: "monthiversary", date: "2025-10-10", title: "One month",
    lines: [
      { s: A, has: "Cant believe it’s already been a month" },
      { s: H, has: "that is so sweet" },
      { s: H, has: "Thank you for always meeting me halfway", key: true },
    ],
  },
  {
    id: "birthday", date: "2025-11-24", title: "00:01, her birthday",
    lines: [
      { s: A, has: "Had to stay up for this one" },
      { s: H, has: "you love me" },
      { s: H, has: "Just come marry me already" },
      { s: H, has: "butterflies in my stomach", key: true },
      { s: A, has: "the butterflies wont stop" },
    ],
  },
  {
    id: "disclaimer", date: "2026-07-22", title: "A formal notice",
    lines: [
      { s: H, has: "*Disclaimer Disclaimer*", key: true },
      { s: A, has: "paying my baba for charm is finally working" },
    ],
  },
  {
    id: "one-year", date: "2026-09-10", title: "One year",
    lines: [
      { s: A, has: "Happy one year, my love", key: true },
      { s: H, has: "You are not tired ?" },
      { s: H, has: "Happy one year anniversary my" },
    ],
  },
  {
    id: "breathe", date: "2025-09-01", title: "Nine days before official",
    lines: [
      { s: A, has: "just be on the call hearing you breathe" },
      { s: H, has: "Why would you want to listen to me" },
      { s: H, has: "like a sick person in a hospital i will be patient" },
      { s: A, has: "I’m obsessed with you", key: true },
    ],
  },
  {
    id: "court", date: "2025-11-30", title: "Legal proceedings",
    lines: [
      { s: H, has: "Take me to court nw" },
      { s: H, has: "Law and Order SVU Kid" },
      { s: A, has: "once court reopens youre going to jail", key: true },
    ],
  },
  {
    id: "today", date: "2026-12-10", title: "10 December 2026. Today.",
    lines: [
      { s: H, has: "you are not a patient person" },
      { s: H, has: "I appreciate your patience, your Witt" },
      { s: A, has: "so patient i am practically in a hospital", key: true },
      { s: H, has: "Not funny" },
      { s: A, has: "are we doing end of year relationship feedback/ wrapped?" },
    ],
  },
]
