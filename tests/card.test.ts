import { test } from "node:test"
import assert from "node:assert/strict"
import type { Msg } from "../lib/whatsapp.ts"
import { buildRecap } from "../lib/generic.ts"
import { persona, personas } from "../lib/persona.ts"
import { cardData } from "../lib/card.ts"

// Two people over 40 days, laughing at nearly everything, busiest on Saturdays in March.
function chat(laugh: boolean): Msg[] {
  const ms: Msg[] = []
  for (let d = 0; d < 40; d++) {
    const base = Date.UTC(2026, 1, 20 + d, 14, 0, 0)
    const sat = new Date(base).getUTCDay() === 6
    for (let i = 0; i < (sat ? 12 : 4); i++) {
      const at = base + i * 90_000
      ms.push({ at, day: new Date(at).toISOString().slice(0, 10), hour: 14, who: i % 2, text: laugh && i % 2 ? "hahaha 😂 you're mad" : "What time are we meeting tomorrow then" })
    }
  }
  return ms
}
const opts = { names: ["Ada", "Ben"], mode: "friends" as const, mood: "funny" as const, style: "coral" as const, sections: ["numbers"] as never, title: "", range: ["2026-01-01", "2026-12-31"] as [string, string], closing: "", excluded: 0 }

test("persona: the habit that stands out, with its real number", () => {
  const funny = buildRecap(chat(true), opts)
  const p = persona(funny)
  assert.equal(p.name, "Comedy Club")
  const share = Math.round(funny.stats.laughs.reduce((a, b) => a + b, 0) / funny.stats.texts * 100)
  assert.equal(p.why, `${share}% of all texts were laughing.`)
  assert.notEqual(persona(buildRecap(chat(false), opts)).name, "Comedy Club")
})

test("card data: counted from the recap, daily grid covers every day", () => {
  const r = buildRecap(chat(true), opts)
  const d = cardData(r)
  assert.equal(d.title, "Ada & Ben")
  assert.equal(d.year, "2026")
  assert.equal(d.texts, r.stats.texts)
  assert.equal(d.streak, 40)
  assert.equal(d.peakDay, "Saturday")
  assert.equal(d.peakMonth, "March")
  assert.equal(d.daily.length, 40)
  assert.equal(d.daily.reduce((a, b) => a + b, 0), r.stats.texts)
  assert.deepEqual(d.people.map(p => p.pct), [50, 50])
  assert.equal(d.emoji, "😂")
})

test("cards: records and head-to-head use only counted numbers", async () => {
  const { cardData } = await import("../lib/card.ts")
  const { buildRecap } = await import("../lib/generic.ts")
  const day = (d: number, h: number) => Date.UTC(2026, 0, d, h)
  const ms = Array.from({ length: 40 }, (_, k) => ({ at: day(1 + (k >> 2), 10 + (k & 3)), who: k % 2, text: k % 5 ? "how was the day today?" : "haha 😂", day: new Date(day(1 + (k >> 2), 10)).toISOString().slice(0, 10) }))
  const r = buildRecap(ms as never, { names: ["Ada", "Bo"], mode: "friends", mood: "funny", style: "coral", sections: ["numbers"] as never, title: "x", range: [ms[0].day, ms.at(-1)!.day], closing: "", excluded: 0 } as never)
  const d = cardData(r)
  assert.equal(d.cast.length, 0)
  assert.deepEqual(d.versus[0], { label: "Texts", a: r.stats.per[0], b: r.stats.per[1] })
  assert.ok(d.records.length >= 3 && d.records.length <= 6)
  assert.equal(d.records[0].value, String(r.stats.busiest.count))
})

test("personalities: ranked, each with its real number, and the first is the main persona", () => {
  const r = buildRecap(chat(true), opts)
  const list = personas(r, 3)
  assert.ok(list.length >= 1 && list.length <= 3)
  assert.equal(list[0].id, persona(r).id)
  assert.equal(new Set(list.map(p => p.id)).size, list.length)
  assert.ok(list.every(p => /\d/.test(p.why)), "every reason quotes a number from the chat")
  assert.equal(cardData(r).personalities.length, list.length)
})

test("personalities: a weekend-only chat is Weekend Warriors, with its real share", () => {
  const ms: Msg[] = []
  for (let d = 0; d < 60; d++) {
    const base = Date.UTC(2026, 0, 3 + d, 21, 0, 0) // from a Saturday
    const dow = new Date(base).getUTCDay()
    if (dow !== 0 && dow !== 6) continue
    for (let i = 0; i < 6; i++) { const at = base + i * 90_000; ms.push({ at, day: new Date(at).toISOString().slice(0, 10), hour: 21, who: i % 2, text: "see you at the place later tonight okay" }) }
  }
  const list = personas(buildRecap(ms, opts), 3)
  assert.ok(list.some(p => p.id === "weekend" && /100%/.test(p.why)), JSON.stringify(list))
  assert.ok(list.length <= 3 && new Set(list.map(p => p.id)).size === list.length)
})
