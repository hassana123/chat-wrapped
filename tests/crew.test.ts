import { test } from "node:test"
import assert from "node:assert/strict"
import type { Msg } from "../lib/whatsapp.ts"
import { buildRecap } from "../lib/generic.ts"
import { findCrew } from "../lib/group.ts"
import { applyThreads, topicInput } from "../lib/topics.ts"

const names = ["Ada", "Bayo", "Chi", "Dele", "Efe", "Femi"]
// A made-up faculty group: a debate, some banter, a sweet text, links, tags.
function chat(): Msg[] {
  const ms: Msg[] = []
  let t = Date.UTC(2026, 2, 2, 9, 0, 0)
  // `to` is the index of the text this one answers (WhatsApp's reply link).
  const say = (who: number, text: string, gap = 75, to?: number) => { t += gap * 1000; ms.push({ at: t, day: new Date(t).toISOString().slice(0, 10), hour: new Date(t).getUTCHours(), who, text, ids: [`m${ms.length}`], ...(to !== undefined ? { repliesTo: [`m${to}`] } : {}) }) }
  const later = (h: number) => { t += h * 3600_000 }
  say(0, "Registration for the second semester closes Friday https://example.edu/reg")
  say(1, "Thanks for the update @⁨Ada⁩")
  later(14)
  // Banter: several people laugh at one line.
  const shoes = ms.length
  say(2, "Who else saw the lecturer arrive with two different shoes today")
  say(3, "💀💀 bro I thought it was a new fashion statement", 75, shoes)
  say(4, "😂😂😂😂", 75, shoes)
  say(5, "😂😂😂 I can't breathe", 75, shoes)
  say(1, "Hahahaha he even wore it with confidence", 75, shoes)
  for (let i = 0; i < 8; i++) say(i % 6, ["lmao", "😂😂", "the confidence was unmatched", "😂", "my stomach", "hahaha", "who has a photo", "stop it 😂"][i], 75, shoes)
  later(14)
  // A debate: long, pointed texts, few laughs.
  const debate = [
    [0, "Removing the fuel subsidy was necessary because the country simply could not keep paying for it, and the money now goes to other things."],
    [1, "That is not true. The prices of everything have tripled and students are feeling it more than anyone else in this faculty right now."],
    [2, "You don't understand the economics. Prove that the money went anywhere useful, show us the evidence please."],
    [0, "The evidence is in the budget. Read it instead of repeating what you saw on social media, the facts are there for everyone."],
    [3, "Abeg both of you calm down, but honestly the transport fares alone are wrong, I spend half my allowance on the bus now."],
    [1, "Facts: tuition went up, feeding went up, transport went up. Which part of that is the economy getting better, tell me?"],
    [4, "This is the problem with this group, every discussion becomes politics and nobody ever agrees with anybody about anything."],
    [2, "@⁨Ada⁩ answer the question about the budget, where exactly did the subsidy money go this year? You keep avoiding it."],
    [0, "@⁨Chi⁩ I have answered it three times already. It's just as if you guys are repeating the same questions on purpose."],
    [5, "Can we at least agree that the students are the ones suffering here, whatever the reason behind the policy was?"],
    [1, "That we can agree on. But the government should be honest about it instead of telling us it is a good thing."],
    [0, "Nobody said it was painless. I said it was necessary, which is a different argument entirely if you read properly."],
  ] as const
  debate.forEach(([w, x], i) => say(w, x, 120, i ? ms.length - 1 : undefined))
  say(2, "I love you all, even when we fight about politics ❤️❤️ you guys are the best part of this faculty", 300)
  say(3, "Aww ❤️")
  later(13)
  return ms
}

const opts = { names, mode: "group" as const, mood: "funny" as const, style: "coral" as const, sections: ["numbers", "highlights", "running", "threads", "awards"] as never, title: "FCS", range: ["2026-01-01", "2026-12-31"] as [string, string], closing: "", excluded: 0 }

test("group Wrapped: no picked highlights or running jokes; group stats instead", () => {
  const r = buildRecap(chat(), opts)
  assert.equal(r.running, undefined)
  assert.deepEqual(r.highlights, [])
  const c = r.crew!
  // Chi's shoes line got laughs; the laughers are counted as hype.
  assert.ok(c.funny[2] >= 1)
  assert.ok(c.hype[4] >= 1 && c.hype[5] >= 1)
  // Following the debate's reply links, Ada and Chi answer each other most.
  assert.deepEqual([c.duos[0].a, c.duos[0].b].sort(), [0, 2])
  assert.ok(c.busiestDay && c.busiestDay.count > 0)
  assert.equal(c.comeback, null) // nobody has 20+ texts and a long gap
})

test("group crew: threads, tags, links, quiet members", () => {
  const ms = chat()
  const c = findCrew(ms, names)
  assert.equal(c.members, 6)
  const debate = c.threads.find(t => t.kind === "debate")
  const banter = c.threads.find(t => t.kind === "banter")
  assert.ok(debate && banter, JSON.stringify(c.threads.map(t => [t.kind, t.texts])))
  assert.equal(debate.people, 6)
  assert.equal(debate.starter, 0)
  assert.ok(debate.lines.every(l => ms.some(m => m.at === l.at && m.text === l.text)))
  assert.equal(c.tagged[0], 2) // Ada, tagged by Bayo and Chi
  assert.equal(c.tagged[2], 1)
  assert.equal(c.links[0], 1)
  // AI titles: kept when clean, refused with numbers.
  const input = topicInput(undefined, c)
  assert.equal(input.threads?.length ?? 0, c.threads.filter(t => t.lines.length >= 3).length)
  assert.ok(debate.lines.length >= 3 && banter.lines.length >= 3, JSON.stringify(c.threads.map(t => [t.kind, t.lines.length])))
  // The AI must point at lines from two or more speakers (evidence) for a title to stand.
  const out = applyThreads(c, { threads: [{ id: debate.id, title: "The subsidy showdown", summary: "Whether removing the fuel subsidy was worth what students now pay.", evidence: [1, 2, 3] }, { id: banter.id, title: "Shoes: 2, lecturer: 0", summary: "x", evidence: [1, 2, 3] }] } as never)
  assert.equal(out.threads.find(t => t.id === debate.id)?.title, "The subsidy showdown")
  assert.equal(out.threads.find(t => t.id === banter.id)?.title, undefined)
  assert.equal(out.threads.find(t => t.id === debate.id)?.texts, debate.texts)
  // No evidence, no title.
  const bare = applyThreads(c, { threads: [{ id: debate.id, title: "The subsidy showdown", summary: "Whether it was worth it." }] } as never)
  assert.equal(bare.threads.find(t => t.id === debate.id)?.title, undefined)
})

test("group awards go to the real winner, two each at most", () => {
  const r = buildRecap(chat(), opts)
  const count = new Map<number, number>()
  for (const a of r.awards) count.set(a.who, (count.get(a.who) ?? 0) + 1)
  assert.ok([...count.values()].every(n => n <= 2), JSON.stringify(r.awards.map(a => [a.name, a.who])))
  const tagged = r.awards.find(a => a.id === "tagged")
  if (tagged) assert.equal(tagged.who, 0)
})

test("cast: one role per regular, no role twice, each with its number", async () => {
  const { findCast } = await import("../lib/cast.ts")
  const weeks: Msg[] = []
  for (let w = 0; w < 8; w++) for (const m of chat()) {
    const at = m.at + w * 7 * 864e5
    weeks.push({ ...m, at, day: new Date(at).toISOString().slice(0, 10),
      ids: m.ids?.map(id => `${w}:${id}`), repliesTo: m.repliesTo?.map(id => `${w}:${id}`),
    })
  }
  const r = buildRecap(weeks, { ...opts, sections: ["threads", "dynamics"] as never })
  const cast = findCast(r)
  assert.ok(cast.length >= 3, JSON.stringify(cast))
  assert.equal(new Set(cast.map(c => c.who)).size, cast.length)
  const roles = cast.map(c => c.role).filter(x => x !== "The Regular")
  assert.equal(new Set(roles).size, roles.length)
  assert.ok(cast.every(c => /\d/.test(c.why)), JSON.stringify(cast.map(c => c.why)))
  // Chi's line was the one everyone laughed at; Efe and Femi only laugh.
  assert.ok(cast.some(c => c.who === 2 && c.role === "The Class Clown") || cast.some(c => c.role === "The Hype Man" && [4, 5].includes(c.who)), JSON.stringify(cast))
})

test("group excerpts link explicit replies and skip interleaved messages", () => {
  const text = [
    "The registration desk moved to the library",
    "Unrelated question about dinner",
    "Use the side entrance by the garden",
    "Another side conversation about music",
    "I'll put a sign at the entrance",
  ]
  const at = Date.UTC(2026, 0, 1, 10)
  const ms: Msg[] = Array.from({ length: 12 }, (_, i) => ({
    at: at + i * 60_000, day: "2026-01-01", hour: 10, who: i % 3,
    ids: [String(i)], text: text[i] ?? ["Apples", "Rain", "Books"][i % 3],
    ...(i === 2 || i === 4 ? { repliesTo: ["0"] } : {}),
  }))
  const crew = findCrew(ms, ["Ada", "Ben", "Chi"])
  const thread = crew.threads[0]
  assert.deepEqual(thread.lines.map(l => l.text), [text[0], text[2], text[4]])
  const accepted = applyThreads(crew, { threads: [{ id: thread.id, title: "Finding the registration desk", summary: "They discuss getting to the library desk.", evidence: [1, 2] }] })
  assert.equal(accepted.threads[0].title, "Finding the registration desk")
})
