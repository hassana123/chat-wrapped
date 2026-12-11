// The same stats cards as the generator makes, for the private Wrapped: built from
// the same chat and the same dates as the deck, so the numbers match.
import { parseRecords, cleanTexts } from "./chat.ts"
import { buildRecap, type Recap } from "./generic.ts"
import type { Msg } from "./whatsapp.ts"

export function oursRecap(raw: string, from: string, to: string): Recap {
  const ms: Msg[] = cleanTexts(parseRecords(raw)).map(t => ({ at: t.at, day: t.day, hour: t.hour, who: t.sender === "Hassana" ? 0 : 1, text: t.text }))
  return buildRecap(ms, {
    names: ["Hassana", "Assad"], mode: "couple", mood: "romantic", style: "coral", sections: ["numbers", "talk"],
    title: "Hassana & Assad", range: [from, to], official: from, closing: "", excluded: 0,
  })
}
