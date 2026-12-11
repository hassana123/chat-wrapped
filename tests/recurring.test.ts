import { test } from "node:test"
import assert from "node:assert/strict"
import type { Msg } from "../lib/whatsapp.ts"
import { findRunning, norm } from "../lib/recurring.ts"
import { findHighlights, type Highlight } from "../lib/generic.ts"
import { swapPool, verdicts } from "../lib/vet.ts"

const DAY = 864e5, t0 = Date.UTC(2026, 0, 5, 12)
const msg = (at: number, who: number, text: string, cut = false): Msg => ({ at, day: new Date(at).toISOString().slice(0, 10), hour: new Date(at).getUTCHours(), who, text, ...(cut ? { cut } : {}) })
/** Ordinary chat on most days, so there's something to stand out from. */
function base(days = 60) {
  const out: Msg[] = []
  const lines = ["where are you", "on my way", "did you buy bread", "not yet", "ok see you soon", "the bus is late again", "I'm at work", "long day"]
  // Not a fixed script: lines come in a shuffled order (seeded, so the test is repeatable).
  let seed = 7
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
  for (let d = 0; d < days; d++) for (let i = 0; i < 4; i++) out.push(msg(t0 + d * DAY + i * 3 * 6e4, (d + i) % 2, lines[Math.floor(rand() * lines.length)]))
  return out
}
const sorted = (ms: Msg[]) => ms.sort((a, b) => a.at - b.at)

test("norm: case, punctuation, emoji and stretched letters", () => {
  assert.equal(norm("Omooo!! 😂"), "omoo")
  assert.equal(norm("Rich KID, abeg"), "rich kid abeg")
})

test("callback phrase: a bit in new sentences each time, with laughs, across weeks", () => {
  const ms = base()
  const uses = ["the rich kid is buying lunch", "ask the rich kid", "rich kid behaviour honestly", "only a rich kid would say that", "rich kid strikes again", "my rich kid friend"]
  uses.forEach((u, i) => { const at = t0 + (i * 9 + 1) * DAY + 5 * 36e5; ms.push(msg(at, i % 2, u), msg(at + 6e4, 1 - (i % 2), "hahaha stop")) })
  const r = findRunning(sorted(ms), 2)
  const hit = r.find(x => x.text === "rich kid")
  assert.ok(hit, JSON.stringify(r.map(x => x.text)))
  assert.equal(hit!.kind, "phrase")
  assert.equal(hit!.days, 6)
  assert.deepEqual(hit!.by, [3, 3])
  assert.equal(hit!.examples[0].lines.find(l => l.key)?.text, "the rich kid is buying lunch")
})

test("ritual: the same opener, same person, same time of day", () => {
  const ms = base()
  for (let d = 0; d < 8; d++) ms.push(msg(t0 + d * 7 * DAY - 6 * 36e5, 0, "E kaaro o, my children"))
  const r = findRunning(sorted(ms), 2)
  assert.ok(r.some(x => x.kind === "ritual" && /kaaro/.test(x.text)), JSON.stringify(r.map(x => [x.kind, x.text])))
})

test("call and response: the same answer, day after day", () => {
  const ms = base()
  for (let d = 0; d < 6; d++) { const at = t0 + (d * 8 + 2) * DAY + 8 * 36e5; ms.push(msg(at, d % 2, "Chai?"), msg(at + 6e4, 1 - (d % 2), "Always")) }
  const r = findRunning(sorted(ms), 2)
  const hit = r.find(x => x.kind === "response")
  assert.equal(hit?.text, "Chai?")
  assert.equal(hit?.reply, "Always")
})

test("ordinary greetings and one-word answers aren't running jokes", () => {
  const ms = base()
  for (let d = 0; d < 20; d++) { const at = t0 + d * 3 * DAY - 5 * 36e5; ms.push(msg(at, 0, "Hello"), msg(at + 6e4, 1, "Yes")) }
  const r = findRunning(sorted(ms), 2)
  assert.ok(!r.some(x => /^hello$/i.test(x.text)), JSON.stringify(r.map(x => x.text)))
})

test("funny picks: laughs in other languages, and a laugh that comments after", () => {
  const ms = base(10)
  const add = (d: number, a: string, b: string) => { const at = t0 + d * DAY + 20 * 36e5; ms.push(msg(at, 0, a), msg(at + 6e4, 1, b)) }
  add(1, "Diego activó la alarma de incendios cocinando paella", "JAJAJAJAJAJA no puede ser")
  add(8, "Ta mère a fait une quiche aux champignons pour moi", "MDRRRR ptdr ptdr")
  add(15, "He said he prefers the report printed. In 2026", "Hahahahaha printed?? is he faxing it to his ancestors 😂😂")
  // A laugh followed by a comment about something else is a reply to another conversation.
  add(22, "You are not funny at all, not even a little bit", "😂😂😂 i like the fact that you believe i will go and read it")
  const keys = findHighlights(sorted(ms), ["A", "B"]).filter(h => h.kind === "funny").map(h => h.lines.find(l => l.key)!.text)
  assert.ok(keys.some(k => k.startsWith("Diego")), JSON.stringify(keys))
  assert.ok(keys.some(k => k.startsWith("Ta mère")), JSON.stringify(keys))
  assert.ok(keys.some(k => k.startsWith("He said")), JSON.stringify(keys))
  assert.ok(!keys.some(k => k.startsWith("You are not funny")), JSON.stringify(keys))
})

test("capitalization alone never produces a highlight", () => {
  const ms = base(10)
  const at = t0 + 3 * DAY + 22 * 36e5
  ms.push(msg(at, 0, "I AM TIRED OF ALWAYS BEING THE ONE WHO PLANS EVERYTHING"), msg(at + 6e4, 1, "I'm sorry. You're right"))
  const at2 = t0 + 5 * DAY + 22 * 36e5
  ms.push(msg(at2, 0, "WE WON THE WHOLE TOURNAMENT BABY LETS GOOO"), msg(at2 + 6e4, 1, "no way!!"))
  const picks = findHighlights(sorted(ms), ["A", "B"])
  assert.ok(!picks.some(h => h.kind === "unhinged" || h.lines.some(l => l.key && l.text === "WE WON THE WHOLE TOURNAMENT BABY LETS GOOO")))
})

test("swap pool: never the AI's rejects, never what's already shown, best first", () => {
  const h = (id: string, at: number): Highlight => ({ id, kind: "funny", title: id, note: "", date: "2026-01-01", lines: [{ who: 0, text: id, at, key: true, skipped: 0 }] })
  const shown = [h("a", 1)]
  const spare = [h("a", 1), h("b", 2), h("c", 3), h("d", 4), h("e", 1)]
  const seen = verdicts({ excerpts: spare.map(x => ({ id: x.id, kind: x.kind, lines: [] })) }, { items: [{ id: "b", coherent: false, score: 9 }, { id: "c", coherent: true, fits: true, score: 6 }, { id: "d", coherent: true, fits: true, score: 9 }] })
  assert.deepEqual(swapPool(spare, shown, seen).map(x => x.id), ["d", "c"])
})

test("pattern highlights use explicit replies across interruptions and AI needs distinct dated evidence", async () => {
  const { readConversations } = await import("../lib/formats.ts")
  const { cleanMessages } = await import("../lib/whatsapp.ts")
  const { patternHighlights } = await import("../lib/generic.ts")
  const { vetInput, applyVetting } = await import("../lib/vet.ts")
  const jan = Date.UTC(2026, 0, 1, 18)
  const [chat] = readConversations([{ name: "result.json", text: JSON.stringify({
    messages: Array.from({ length: 8 }, (_, day) => {
      const id = day * 4 + 1
      const message = (offset: number, from: string, text: string, reply_to_message_id?: number) => ({
        date: new Date(jan + day * 864e5 + offset * 60_000).toISOString(), type: "message",
        id: id + offset, from, text, reply_to_message_id,
      })
      return [
        message(0, "A", "Emergency biscuit protocol"),
        message(1, "A", "The printer needs more paper today"),
        message(2, "B", "Deploy the custard creams", id),
        message(3, "B", "The printer needs servicing too"),
      ]
    }).flat(),
  }) }])
  const messages = cleanMessages(chat.raws, ["A", "B"])
  const pattern = findRunning(messages).find(p => p.kind === "response" && p.text === "Emergency biscuit protocol")
  assert.ok(pattern)
  assert.deepEqual(pattern.examples.map(e => e.lines.map(l => l.text)), Array.from({ length: 2 }, () => ["Emergency biscuit protocol", "Deploy the custard creams"]))
  const highlights = patternHighlights([pattern])
  const recap = { highlights, sections: ["running", "highlights"], running: [pattern] } as never
  const input = vetInput(highlights, recap)
  assert.deepEqual(input.excerpts[0].lines.filter(l => l.key).map(l => l.day), pattern.examples.map(e => e.day))
  const verdict = { id: pattern.id, coherent: true, fits: true, score: 9, context: "A familiar answer to the biscuit call." }
  assert.equal(applyVetting(recap, [], input, { items: [{ ...verdict, evidence: [1, 2] }] }).running?.[0].note, undefined)
  assert.equal(applyVetting(recap, [], input, { items: [{ ...verdict, evidence: [1, 3] }] }).running?.[0].note, verdict.context)
})
