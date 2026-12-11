import { test } from "node:test"
import assert from "node:assert/strict"
import { mergeSenderVariants, type Msg, type Raw } from "../lib/whatsapp.ts"
import { findCrew } from "../lib/group.ts"
import { hasLead } from "../lib/cast.ts"
import { applyThreads, applyTopics, type Topics } from "../lib/topics.ts"

const raw = (sender: string, at = 1): Raw => ({ at, sender, body: "hi", system: false })

test("the same person written two ways is one sender; different people are not merged", () => {
  const raws = [raw("Factor"), raw("Factor"), raw("~ Factor"), raw("+234 801 234 5678"), raw("+2348012345678"), raw("+2348012345678"), raw("Ada"), raw("Adam")]
  const { merged } = mergeSenderVariants(raws)
  assert.deepEqual(merged.sort(), [["+234 801 234 5678", "+2348012345678"], ["~ Factor", "Factor"]])
  assert.deepEqual([...new Set(raws.map(r => r.sender))].sort(), ["+2348012345678", "Ada", "Adam", "Factor"])
})

test("a thin lead is not a title", () => {
  assert.equal(hasLead([10, 9.5, 3]), false)
  assert.equal(hasLead([12, 9, 3]), true)
  assert.equal(hasLead([0, 0]), false)
  assert.equal(hasLead([5]), true)
})

const ms = (rows: [number, number, string, Partial<Msg>?][]): Msg[] => rows.map(([min, who, text, extra], i) => ({ at: Date.UTC(2026, 0, 1, 10, min), day: "2026-01-01", hour: 10, who, text, ids: [`m${i}`], ...extra }))

test("duos follow a real reply link, even hours later; without one, the next text within 5 minutes", () => {
  const people = ["Ada", "Bo", "Chi"]
  // Chi answers Ada's text (index 0) 200 minutes later through a reply link; Bo's text right after Ada's is plain adjacency.
  const rows = ms([[0, 0, "who has the notes for the lecture"], [1, 1, "i have them"], [200, 2, "me too please send", { repliesTo: ["m0"] }]])
  const duos = findCrew(rows, people).duos
  const has = (a: number, b: number) => duos.some(d => [d.a, d.b].sort().join() === [a, b].sort().join())
  assert.ok(has(0, 2), JSON.stringify(duos))
  assert.ok(has(0, 1))
  // The reply to Ada is not also counted as an answer to Bo.
  assert.ok(!has(1, 2))
})

test("pasted notices don't make someone the Lecturer", () => {
  const long = "Notice: ".padEnd(900, "x")
  const rows = ms([[0, 0, long], [1, 0, "ok"], [2, 1, "a normal text of average length"], [3, 1, "another one of similar size"]])
  const c = findCrew(rows, ["Ada", "Bo"])
  assert.equal(c.typedLen[0], 2) // only "ok" was typed
})

const crew = (): Parameters<typeof applyThreads>[0] => ({ threads: [{ id: "t1", kind: "debate", day: "2026-01-01", from: 0, to: 1, texts: 12, people: 3, starter: 0, by: [], laughs: 0, lines: [{ who: 0, text: "a", at: 0, key: true, skipped: 0 }, { who: 1, text: "b", at: 1, key: false, skipped: 0 }], title: undefined }] } as never)

test("AI text never carries numbers, speaker letters or an unsupported title", () => {
  const c = crew()
  for (const bad of ["Top 3 reasons", "P1 vs P2", "Debate of 2026", "x".repeat(60)]) {
    const out = applyThreads(c, { threads: [{ id: "t1", title: bad, summary: "A calm summary", evidence: [1, 2] }] } as never)
    assert.equal(out.threads[0].title, undefined, bad)
  }
  const ok = applyThreads(c, { threads: [{ id: "t1", title: "The big debate", summary: "People disagreed politely", evidence: [1, 2] }] } as never)
  assert.equal(ok.threads[0].title, "The big debate")
  // Evidence from one speaker only is not enough.
  const one = applyThreads(c, { threads: [{ id: "t1", title: "The big debate", summary: "x", evidence: [1] }] } as never)
  assert.equal(one.threads[0].title, undefined)
  const t = { list: [{ id: "a", name: "food", words: [], signature: [], convos: 3, examples: [] }], convos: 3 } as unknown as Topics
  const topics = applyTopics(t, { topics: [{ id: "a", name: "Food in 2026", summary: "About P1 eating" }], overall: "They talk about 5 things" } as never)
  assert.equal(topics.list[0].label, undefined)
  assert.equal(topics.list[0].summary, undefined)
  assert.equal(topics.overall, undefined)
})
