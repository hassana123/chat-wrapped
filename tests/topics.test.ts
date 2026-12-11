import { test } from "node:test"
import assert from "node:assert/strict"
import type { Msg } from "../lib/whatsapp.ts"
import { applyTopics, findTopics, topicInput } from "../lib/topics.ts"

// Ten days; each day a work talk in the morning, food in the evening, and a little filler.
function chat(): Msg[] {
  const ms: Msg[] = []
  const at = (d: number, h: number, m: number) => Date.UTC(2026, 0, 1 + d, h, m, 7)
  const say = (d: number, h: number, m: number, who: number, text: string) => ms.push({ at: at(d, h, m), day: new Date(at(d, h, m)).toISOString().slice(0, 10), hour: h, who, text })
  for (let d = 0; d < 10; d++) {
    say(d, 9, 0, 0, "The meeting with the client ran over again")
    say(d, 9, 2, 1, "Your boss and his meetings 😂")
    say(d, 9, 4, 0, "He wants the whole project redone by Friday, the Lagos office too")
    say(d, 9, 6, 1, "That job is wild")
    if (d < 6) {
      say(d, 19, 0, 1, "What are we eating tonight")
      say(d, 19, 3, 0, "Jollof rice and chicken")
      say(d, 19, 5, 1, "I am so hungry, bring food")
      say(d, 19, 8, 0, "Ok coming")
    }
    say(d, 23, 0, 0, "night")
    say(d, 23, 1, 1, "night night")
    say(d, 23, 2, 0, "sleep well")
    say(d, 23, 3, 1, "you too")
  }
  return ms
}

test("topics: counted per conversation, ranked, with real examples", () => {
  const t = findTopics(chat(), 2)
  assert.equal(t.convos, 26)
  assert.deepEqual(t.list.map(x => x.name), ["Work", "Food"])
  const [work, food] = t.list
  assert.equal(work.convos, 10)
  assert.equal(food.convos, 6)
  assert.ok(work.words.includes("meeting"))
  assert.ok(work.signature.includes("lagos"), JSON.stringify(work.signature))
  // An excerpt is real lines from one conversation, opening on the topic.
  const ex = food.examples[0]
  assert.ok(ex.lines[0].key && /eating/.test(ex.lines[0].text))
  assert.ok(ex.lines.every(l => chat().some(m => m.text === l.text && m.at === l.at)))
})

test("topics: what goes to the AI, and AI text is checked", () => {
  const t = findTopics(chat(), 2)
  const input = topicInput(t)
  assert.equal(input.topics[0].share, Math.round(10 / 26 * 100))
  assert.ok(input.topics[0].lines.length >= 1 && input.topics[0].lines[0].every(l => typeof l.who === "number"))
  const out = applyTopics(t, {
    topics: [
      { id: "topic-work", name: "Office life and the never-ending meetings", summary: "Long meetings, a demanding boss and a project redo.", evidence: [1, 2] },
      { id: "topic-food", name: "Dinner in 3 steps", summary: "P1 is always hungry", evidence: [1, 2] },
    ],
    overall: "Mostly work and deadlines.",
    overallEvidence: ["topic-work"],
  })
  assert.equal(out.list[0].label, undefined) // over 40 characters
  assert.equal(out.list[0].summary, "Long meetings, a demanding boss and a project redo.")
  assert.equal(out.list[1].label, undefined) // numbers are refused
  assert.equal(out.list[1].summary, undefined) // speaker labels are refused
  assert.equal(out.overall, "Mostly work and deadlines.")
  assert.equal(out.list[0].convos, 10) // counts never change
  const weak = applyTopics(t, { topics: [{ id: "topic-work", summary: "A dramatic deadline.", evidence: [1, 1, 99] }], overall: "A dramatic deadline.", overallEvidence: ["topic-work"] })
  assert.equal(weak.list[0].summary, undefined)
  assert.equal(weak.overall, undefined)
})
