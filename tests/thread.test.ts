import { test } from "node:test"
import assert from "node:assert/strict"
import type { Msg } from "../lib/whatsapp.ts"
import { crossed, hasSeconds, linked, oneThread } from "../lib/thread.ts"
import { findHighlights } from "../lib/generic.ts"

const t0 = Date.UTC(2026, 6, 27, 14, 27, 7)
const m = (sec: number, who: number, text: string): Msg => ({ at: t0 + sec * 1000, day: "2026-07-27", hour: 14, who, text })

test("a long reply seconds after a question was typed before it: crossed", () => {
  const q = m(0, 0, "So are you saying youre a 2000 baby?")
  const long = m(6, 1, "Quick question Your atm card that was stolen (OPay) The pin for it - is it the same pin you use with your other cards")
  assert.equal(crossed(q, long, true), true)
  assert.equal(crossed(q, m(6, 1, "😂😂😂"), true), false)
  assert.equal(crossed(q, m(90, 1, long.text), true), false)
  assert.equal(crossed(q, long, false), false) // no seconds in the export: can't tell
  assert.equal(hasSeconds([q, long]), true)
  assert.equal(hasSeconds([{ ...q, at: Date.UTC(2026, 0, 1, 10, 5) }]), false)
})

test("linked: reactions and answers yes; an unrelated comment or question no", () => {
  assert.ok(linked("He said he prefers it printed. In 2026", "😂😂😂"))
  assert.ok(linked("He said he prefers it printed", "Hahaha printed?? is he faxing it", true))
  assert.ok(linked("Good night my darling cultist", "😂😂😂 im speechless", true))
  assert.ok(linked("did you find a way to copy and paste?", "Copy and paste was not working at all this morning"))
  assert.ok(linked("Is that a good idea?", "It is because you love those black and white sitcoms so much"))
  assert.ok(!linked("You are not funny", "😂😂😂 i like the fact that you believe i will go and read it", true))
  assert.ok(!linked("get well soon ❤️", "Do I need therapy?"))
})

test("oneThread: drops a crossed reply and an off-topic run from the same person", () => {
  const ms = [
    m(0, 0, "Rich kids. See egg everywhere, egg that is 400 per one"),
    m(150, 0, "They all look good. Or maybe its love thats making me blind"),
    m(160, 0, "Third time is the charm"),
    m(200, 1, "That's crazy because I do not recall"),
  ]
  assert.deepEqual(oneThread(ms, 0, 0, 3, true), [0, 0])
  const chat = [m(0, 0, "Tell him to check his inbox"), m(40, 1, "He said he prefers the report printed"), m(45, 0, "😂😂😂"), m(50, 1, "Anyway what are we eating tonight, I was thinking jollof or maybe the new suya spot by the junction")]
  assert.deepEqual(oneThread(chat, 0, 1, 3, true), [0, 2])
})

test("highlights never show a reply that crossed the line it seems to answer", () => {
  const ms: Msg[] = []
  for (let d = 0; d < 3; d++) {
    const at = t0 + d * 864e5
    ms.push({ at, day: `2026-07-${27 + d}`, hour: 14, who: 0, text: "You will never say something straight, always mysterious. So are you a 2000 baby?" })
    ms.push({ at: at + 6000, day: `2026-07-${27 + d}`, hour: 14, who: 1, text: "Quick question, your card that was stolen, is the pin the same one you use for your other cards? If it is you should change it" })
  }
  assert.equal(findHighlights(ms, ["A", "B"]).filter(h => h.kind === "everyday").length, 0)
})
