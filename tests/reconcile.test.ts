import { test } from "node:test"
import assert from "node:assert/strict"
import { compareExports, finishMerge, reconcileExports } from "../lib/reconcile.ts"
import { conversationHabits } from "../lib/conversation-habits.ts"
import { parseExport, type Raw } from "../lib/whatsapp.ts"

const start = Date.UTC(2025, 0, 1, 20)
const minute = 60_000
const row = (m: number, sender: string, body: string): Raw => ({ at: start + m * minute, sender, body, system: false })
const anchors = [row(0, "Ada", "Meet me outside the bakery"), row(2, "Ben", "I brought the umbrella")]
const otherAnchors = [row(0, "A. A.", "Meet me outside the   bakery"), row(2, "+1 555 0100", "I brought the umbrella")]
const compare = (a: Raw[], b: Raw[]) => {
  const result = compareExports(a, b)
  const mapping = result.options[1].matches > result.options[0].matches ? 1 : 0
  return { result, mapping }
}

test("reconcile keeps each original occurrence, recovers omissions and preserves sources", () => {
  const a = [...anchors, row(5, "Ada", "Okay"), row(5, "Ada", "Okay"), row(7, "Ben", "This message was deleted")]
  const b = [...otherAnchors, row(4, "+1 555 0100", "I will be there in a minute"), row(5, "A. A.", "Okay")]
  const { result, mapping } = compare(a, b)
  assert.deepEqual(result.options[mapping].mapping, ["A. A.", "+1 555 0100"])
  const { messages, summary } = finishMerge(reconcileExports(result, mapping, 0))
  assert.deepEqual(summary, { first: 4, second: 4, duplicates: 3, recovered: 1, onlyFirst: 1, firstGapDays: 0, secondGapDays: 0, conflicts: 0, total: 5 })
  assert.deepEqual(messages.map(m => m.text), [anchors[0].body, anchors[1].body, b[2].body, "Okay", "Okay"])
  assert.deepEqual(messages[0].origins, [{ side: "first", record: 0, at: start }, { side: "second", record: 0, at: start }])
  assert.equal(messages[2].who, 1)
  assert.equal(messages[2].origins[0].side, "second")
})

test("an inferred clock shift aligns dates and uses the more precise original timestamp", () => {
  const a = parseExport("01/01/25, 20:00 - Ada: Meet me outside the bakery\n01/01/25, 20:02 - Ben: I brought the umbrella", "dmy")
  const b = parseExport("[02/01/2025, 01:30:15] A. A.: Meet me outside the bakery\n[02/01/2025, 01:32:30] +1 555 0100: I brought the umbrella", "dmy")
  const { result, mapping } = compare(a, b)
  const offset = -330 * minute
  assert.equal(result.options[mapping].offset, offset)
  const { messages, summary } = finishMerge(reconcileExports(result, mapping, offset))
  assert.equal(summary.duplicates, 2)
  assert.equal(messages[0].at, start + 15_000)
  assert.equal(messages[0].origins[1].at, b[0].at)
  assert.equal(messages[0].day, "2025-01-01")
})

test("timestamp and edited-text conflicts are kept until the creator resolves them", () => {
  const a = [...anchors, row(3, "Ada", "Dinner is at seven."), row(10, "Ben", "Tell me when you arrive")]
  const b = [...otherAnchors, row(3, "A. A.", "Dinner is at eight. <This message was edited>"), row(15, "+1 555 0100", "Tell me when you arrive")]
  const { result, mapping } = compare(a, b)
  const plan = reconcileExports(result, mapping, 0)
  assert.deepEqual(plan.conflicts.map(c => c.reason), ["time", "text"])
  assert.equal(finishMerge(plan).summary.total, 6)
  const decisions = Object.fromEntries(plan.conflicts.map(c => [c.id, "second" as const]))
  const { messages, summary } = finishMerge(plan, decisions)
  assert.equal(summary.total, 4)
  assert.equal(messages[2].text, "Dinner is at eight.")
  assert.equal(messages[3].at, start + 15 * minute)
  assert.equal(messages[3].origins.length, 2)
})

test("unrelated exports and unsupported sender mappings cannot be merged", () => {
  const other = [row(0, "Ada", "I forgot to feed the cat"), row(2, "Ben", "I already did this morning")]
  assert.throws(() => reconcileExports(compareExports(anchors, other), 0, 0), /enough matching messages/)
  const { result, mapping } = compare(anchors, otherAnchors)
  assert.throws(() => reconcileExports(result, 1 - mapping, 0), /enough matching messages/)
})

test("sparse exports require manual confirmation and the same sender names", () => {
  const other = [row(8000, "Ben", "I got your note from last week"), row(8040, " ADA ", "I will call you tomorrow")]
  const c = compareExports(anchors, other)
  const mapping = c.options.findIndex(o => o.sameSenders)
  assert.notEqual(mapping, -1)
  assert.equal(c.options[mapping].matches, 0)
  assert.throws(() => reconcileExports(c, mapping, 0), /enough matching messages/)
  assert.throws(() => reconcileExports(c, 1 - mapping, 0, true), /enough matching messages/)
  assert.throws(() => reconcileExports(c, mapping, 15 * minute, true), /time difference/)
  const { summary } = finishMerge(reconcileExports(c, mapping, 0, true))
  assert.deepEqual(summary, { first: 2, second: 2, duplicates: 0, recovered: 2, onlyFirst: 2, firstGapDays: 1, secondGapDays: 1, conflicts: 0, total: 4 })
  const { messages } = finishMerge(reconcileExports(c, mapping, 0, true))
  assert.equal(messages.find(m => m.origins[0].side === "second")?.cut, true)
})

test("conversation measurements use confirmed chronology and the selected date window", () => {
  const a = [...anchors, row(1500, "Ada", "Goodnight from the bakery")]
  const b = [...otherAnchors, row(1502, "+1 555 0100", "Sleep well")]
  const { result, mapping } = compare(a, b)
  const habits = conversationHabits(finishMerge(reconcileExports(result, mapping, 0)).messages, 2)
  assert.deepEqual(habits.starts, [2, 0])
  assert.deepEqual(habits.ends, [0, 1])
  assert.deepEqual(habits.revivals, [1, 0])
  assert.deepEqual(habits.goodnights, [1, 0])
  assert.equal(habits.months[0].perActiveDay, 2)
})

test("the generator worker builds and forgets a merged recap through its normal messages", async t => {
  const replies: Record<string, any>[] = []
  const worker = { postMessage: (reply: Record<string, any>) => replies.push(reply), onmessage: undefined as ((event: { data: unknown }) => void) | undefined }
  Object.defineProperty(globalThis, "self", { configurable: true, value: worker })
  t.after(() => { Reflect.deleteProperty(globalThis, "self") })
  await import("../lib/gen-worker.ts")
  const send = (data: unknown) => { worker.onmessage!({ data }); return replies.at(-1)! }
  const buffer = (lines: string[]) => new TextEncoder().encode(lines.join("\n")).buffer
  assert.equal(send({ type: "load", name: "first.txt", buffer: buffer([
    "13/01/25, 20:00 - Ada: Meet me outside the bakery",
    "13/01/25, 20:02 - Ben: I brought the umbrella",
  ]) }).type, "loaded")
  const mapping = send({ type: "merge-load", name: "second.txt", buffer: buffer([
    "13/01/25, 20:00 - A: Meet me outside the bakery",
    "13/01/25, 20:02 - B: I brought the umbrella",
    "15/01/25, 21:00 - A: Goodnight from the bakery",
  ]) })
  assert.equal(mapping.type, "merge-mapping")
  assert.equal(send({ type: "merge-compare", mapping: 0, offset: 0 }).summary.total, 3)
  send({ type: "merge-accept" })
  assert.deepEqual(replies.find(r => r.type === "merge-accepted")?.range, ["2025-01-13", "2025-01-15"])
  const source = send({ type: "merge-review", page: 0, query: "goodnight from the bakery" })
  assert.equal(source.found, 1)
  assert.equal(source.examples[0].origins[0].side, "second")
  const options = { names_in_file: ["Ada", "Ben"], names: ["Ada", "Ben"], range: ["2025-01-13", "2025-01-15"], sections: ["numbers", "highlights"], title: "", closing: "" }
  const built = send({ type: "build", options })
  assert.equal(built.type, "built")
  assert.equal(built.recap.stats.texts, 3)
  assert.deepEqual(built.recap.conversation.revivals, [1, 0])
  assert.ok(!JSON.stringify(built).includes('"origins"'))
  const quote = send({ type: "excerpt", anchor: { who: 0, at: Date.UTC(2025, 0, 13, 20), text: "Meet me outside the bakery" }, editId: "pattern-example", before: 0, after: 0 })
  assert.equal(quote.editId, "pattern-example")
  assert.equal(quote.lines.length, 1)
  assert.equal(send({ type: "excerpt", i: quote.i, editId: quote.editId, before: 0, after: 1 }).lines.length, 2)
  send({ type: "merge-remove" })
  assert.equal(send({ type: "build", options }).recap.stats.texts, 2)
})
