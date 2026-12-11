import { test } from "node:test"
import assert from "node:assert/strict"
import { cleanMessages, type Raw } from "../lib/whatsapp.ts"
import { buildRecap, computeStats, findAwards } from "../lib/generic.ts"
import { findAmebo } from "../lib/amebo.ts"
import { decide, pickValid, relationshipSamples, reviewedRelationship, signals, MODE_IDS } from "../lib/decide.ts"
import { slangCandidates, applySlang } from "../lib/slang.ts"

const t0 = Date.UTC(2026, 0, 5, 12)
const raw = (i: number, sender: string, text: string): Raw => ({ at: t0 + i * 60_000, sender, body: text, system: false })

test("automatic labels need a matching direct clue for a specific relationship", () => {
  const messages = cleanMessages([
    raw(0, "Ada", "Tell your boyfriend happy birthday! ❤️"),
    raw(1, "Ben", "You're my best friend."),
    raw(2, "Ada", "We are dating now."),
  ], ["Ada", "Ben"])
  const samples = relationshipSamples(messages)
  assert.deepEqual(samples.map(s => s.id), [2, 1])
  assert.equal(reviewedRelationship({ relationship: ["couple"], relationshipEvidence: [2] }, samples, false), "couple")
  assert.equal(reviewedRelationship({ relationship: ["couple"], relationshipEvidence: [0, 1] }, samples, false), "friends")
  assert.equal(reviewedRelationship({ relationship: ["besties"] }, samples, false), "friends")
  assert.equal(reviewedRelationship({ relationship: ["couple"], relationshipEvidence: [2] }, samples, true), "group")
})

test("large public chats count every message and keep all participant slots", () => {
  const ms = Array.from({ length: 150_000 }, (_, i) => ({
    who: i % 2 === 0 ? 0 : 2,
    at: t0 + i * 100,
    day: "2026-01-05",
    hour: 12,
    text: i === 0 ? "Did you hear about Ada?" : i === 1 ? "Apparently she quit." : "Okay.",
  }))
  const stats = computeStats(ms, undefined, 4)
  assert.equal(stats.texts, ms.length)
  assert.deepEqual(stats.per, [75_000, 0, 75_000, 0])
  const gossip = findAmebo(ms, 8, 4)
  assert.deepEqual(gossip.starters, [1, 0, 0, 0])
  assert.equal(gossip.messages, ms.length)
})

test("group chats: everyone counts, and awards beat the runner-up", () => {
  const people = ["Ada", "Ben", "Cy"]
  const raws: Raw[] = []
  for (let i = 0; i < 90; i++) raws.push(raw(i, people[i % 6 < 3 ? 0 : i % 6 < 5 ? 1 : 2], `message ${i} about lunch?`))
  raws.push(raw(200, "Stranger", "not in the Wrapped"))
  const ms = cleanMessages(raws, people)
  assert.deepEqual([...new Set(ms.map(m => m.who))].sort(), [0, 1, 2])
  assert.equal(ms.length, 90)
  const s = computeStats(ms, undefined, 3)
  assert.deepEqual(s.per, [45, 30, 15])
  const awards = findAwards(s, people)
  assert.equal(awards.find(a => a.id === "main")?.who, 0)
  assert.equal(awards.find(a => a.id === "lurker")?.who, 2)
  for (const a of awards) assert.ok(a.who >= 0 && a.who < 3)
})

test("group recap keeps all names and a per-person split", () => {
  const people = ["Ada", "Ben", "Cy", "Dee"]
  const raws = Array.from({ length: 80 }, (_, i) => raw(i, people[i % 4], `hello there number ${i}`))
  const ms = cleanMessages(raws, people)
  const r = buildRecap(ms, { names: people, mode: "group", modes: ["group", "friends"], mood: "funny", moods: ["funny"], style: "coral", sections: ["numbers", "talk", "amebo"], range: ["2026-01-01", "2026-12-31"], title: "", closing: "" } as never)
  assert.equal(r.names.length, 4)
  assert.equal(r.stats.per.length, 4)
  assert.deepEqual(r.modes, ["group", "friends"])
})

test("deciding: groups, couples and friends from the chat's own signals", () => {
  const mk = (texts: string[], n = 2) => texts.map((text, i) => ({ at: t0 + i * 60_000, day: "2026-01-05", hour: 12, who: i % n, text }))
  const couple = mk(Array.from({ length: 100 }, (_, i) => i % 3 ? "i love you baby ❤️" : "see you later"))
  assert.equal(decide(signals(couple, 2)).modes[0], "couple")
  assert.ok(decide(signals(couple, 2)).moods.includes("romantic"))
  const pals = mk(Array.from({ length: 100 }, (_, i) => i % 2 ? "😂😂 no way" : "did you finish the assignment"))
  assert.ok(["friends", "besties"].includes(decide(signals(pals, 2)).modes[0]))
  assert.equal(decide(signals(pals, 2)).moods[0], "funny")
  const group = mk(Array.from({ length: 100 }, () => "who is coming tonight"), 5)
  const g = decide(signals(group, 5))
  assert.equal(g.modes[0], "group")
  assert.ok(!g.moods.includes("romantic"))
})

test("AI answers only count when they're valid choices", () => {
  assert.deepEqual(pickValid(["couple", "nonsense", "couple", "family", "group"], MODE_IDS, 2), ["couple", "family"])
  assert.deepEqual(pickValid("besties", MODE_IDS, 2), ["besties"])
  assert.deepEqual(pickValid(42, MODE_IDS, 2), [])
})

test("group slang: owned by one person, or shared (-1)", () => {
  const people = ["Ada", "Ben", "Cy"]
  const texts: Raw[] = []
  for (let i = 0; i < 30; i++) texts.push(raw(i, "Ada", `wahala dey this morning ${i}`))
  for (let i = 30; i < 60; i++) texts.push(raw(i, people[i % 3], `omo e choke well well ${i}`))
  const ms = cleanMessages(texts, people)
  const input = slangCandidates(ms, people)
  const res = applySlang(input, { slang: [{ term: "wahala", meaning: "trouble", examples: [0] }, { term: "omo", meaning: "wow", examples: [0] }] })
  assert.equal(res.slang.find(s => s.term === "wahala")?.who, 0)
  assert.equal(res.slang.find(s => s.term === "omo")?.who, -1)
  assert.equal(res.slang[0].n.length, 3)
})

test("slang with no message long enough to quote is left out", () => {
  const raws = Array.from({ length: 20 }, (_, i) => raw(i, i % 2 ? "Ada" : "Ben", "lmaooo"))
  const ms = cleanMessages(raws, ["Ada", "Ben"])
  const res = applySlang(slangCandidates(ms, ["Ada", "Ben"]), { slang: [{ term: "lmaoo", meaning: "big laugh", examples: [0] }] })
  assert.equal(res.slang.length, 0)
})

test("group name comes from WhatsApp's notices, the latest one winning", async () => {
  const { groupName, parseExport } = await import("../lib/whatsapp.ts")
  const txt = [
    "03/01/2026, 18:00 - Ada created group \"Old Name\"",
    "03/01/2026, 18:01 - Ada: hi all",
    "04/01/2026, 09:00 - Ben changed the subject from \"Old Name\" to \"Lagos Crew\"",
    "[05/01/2026, 10:00:00] Lagos Crew: \u200eChioma changed the group name to “Lagos Crew 🔥”",
  ].join("\n")
  assert.equal(groupName(parseExport(txt, "dmy")), "Lagos Crew 🔥")
  assert.equal(groupName(parseExport("03/01/2026, 18:01 - Ada: we changed the subject to maths", "dmy")), null)
})
