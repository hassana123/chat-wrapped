import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { cleanMessages, detectOrder, parseExport, senders } from "../lib/whatsapp.ts"
import { buildRecap, computeStats } from "../lib/generic.ts"
import { analyze } from "../lib/analyze.ts"

test("Android 24h export, month-first dates, notices and media removed", () => {
  const raw = [
    "12/31/24, 21:40 - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.",
    "12/31/24, 21:41 - Ada Lovelace: Happy new year",
    "almost",
    "12/31/24, 21:42 - Ben: <Media omitted>",
    "12/31/24, 21:43 - Ben: This message was deleted",
    "12/31/24, 23:59 - Ben: Missed voice call",
    "1/1/25, 00:01 - Ben: Happy new year!!",
    "1/1/25, 00:02 - Ada Lovelace: IMG-2025.jpg (file attached)",
    "my caption",
  ].join("\n")
  const { order } = detectOrder(raw)
  assert.equal(order, "mdy")
  const raws = parseExport(raw, order)
  assert.deepEqual(senders(raws).map(s => s.name).sort(), ["Ada Lovelace", "Ben"])
  const ms = cleanMessages(raws, ["Ada Lovelace", "Ben"])
  assert.deepEqual(ms.map(m => m.text), ["Happy new year\nalmost", "Happy new year!!"])
  assert.equal(ms[1].day, "2025-01-01")
  assert.equal(ms[1].hour, 0)
})

test("iPhone 12h export with caption before an omission marker", () => {
  const raw = "[03/02/2025, 9:05:11\u202fPM] Ann: hi\n[03/02/2025, 9:06:00\u202fPM] Bo: look at this\n\u200eimage omitted\n[13/02/2025, 7:00:00\u202fAM] Bo: hi hi"
  const { order } = detectOrder(raw)
  assert.equal(order, "dmy")
  const ms = cleanMessages(parseExport(raw, order), ["Ann", "Bo"])
  assert.deepEqual(ms.map(m => [m.who, m.text, m.hour]), [[0, "hi", 21], [1, "hi hi", 7]])
})

const CHAT = "data/_chat.txt"
test("generic engine agrees with the hand-built Wrapped on the real archive", { skip: !existsSync(CHAT) }, () => {
  const raw = readFileSync(CHAT, "utf8")
  const raws = parseExport(raw, detectOrder(raw).order)
  const ppl = senders(raws).map(p => p.name)
  const pair = [ppl.find(n => /hassana/i.test(n))!, ppl.find(n => /assad/i.test(n))!] as [string, string]
  const all = cleanMessages(raws, pair)
  const ref = analyze(raw)
  const rel = all.filter(m => m.day >= "2025-09-10" && m.day <= "2026-12-10")
  const s = computeStats(rel)
  assert.equal(all.length, ref.source.texts)
  assert.equal(s.texts, ref.relationship.texts)
  assert.deepEqual(s.per, [ref.relationship.byPerson.Hassana, ref.relationship.byPerson.Assad])
  const r = buildRecap(all, { names: ["Hassana", "Assad"], mode: "couple", mood: "funny", style: "plum", sections: ["numbers", "talk", "highlights", "awards"], title: "Dating Wrapped", range: ["2025-09-10", "2026-12-10"], closing: "x", excluded: 0 })
  // Every highlight line is a real message, verbatim, by the stated sender, in order.
  const key = new Set(all.map(m => `${m.at}|${m.who}|${m.text}`))
  for (const h of r.highlights) {
    assert.equal(h.lines.filter(l => l.key).length, 1)
    for (const l of h.lines) assert.ok(key.has(`${l.at}|${l.who}|${l.text}`), `not verbatim: ${l.text}`)
  }
  assert.ok(r.highlights.length >= 5)
  assert.ok(r.awards.length >= 4)
  console.log(JSON.stringify({ texts: s.texts, hl: r.highlights.map(h => `${h.kind} ${h.date}`), aw: r.awards.map(a => `${a.name}→${a.who}`), sig: s.signatures, emojis: s.emojis.slice(0, 4), streak: s.streak, reply: s.replyMins }))
})

test("private link: opens with its own key, needs the passcode when set, rejects tampering", async () => {
  const { seal, open, needsPass } = await import("../lib/seal.ts")
  const recap = { v: 1, names: ["A", "B"], closing: "hi", stats: { texts: 3 } } as never
  const k = await seal(recap)
  assert.ok(!needsPass(k))
  assert.deepEqual(await open(k), recap)
  const p = await seal(recap, "tomato")
  assert.ok(needsPass(p) && !p.includes("tomato"))
  assert.deepEqual(await open(p, "tomato"), recap)
  await assert.rejects(open(p, "potato"))
  await assert.rejects(open(p))
  const parts = k.split("."); parts[1] = parts[1].slice(0, -4) + (parts[1].endsWith("AAAA") ? "BBBB" : "AAAA")
  await assert.rejects(open(parts.join(".")))
})

test("soundtrack links: playlists and single songs", async () => {
  const { parseSoundtrack } = await import("../lib/soundtrack.ts")
  assert.deepEqual(parseSoundtrack("https://music.youtube.com/playlist?list=PLiicZl67lD1CIB0EtZm9yo6hmRGVqcKIq&si=utfE6di7y8Pz8yGv&drli=1"), { playlist: "PLiicZl67lD1CIB0EtZm9yo6hmRGVqcKIq" })
  assert.deepEqual(parseSoundtrack("https://music.youtube.com/watch?v=GsY2uiXkee4&si=n-Li12z4PCL6aRL_"), { song: "GsY2uiXkee4" })
  assert.deepEqual(parseSoundtrack("https://youtu.be/dQw4w9WgXcQ?si=x"), { song: "dQw4w9WgXcQ" })
  assert.deepEqual(parseSoundtrack("youtube.com/shorts/Fhx6yP3hG5Y"), { song: "Fhx6yP3hG5Y" })
  assert.deepEqual(parseSoundtrack("https://www.youtube.com/watch?list=PLabcdefghijklmn"), { playlist: "PLabcdefghijklmn" })
  assert.equal(parseSoundtrack("https://evil.example/watch?v=dQw4w9WgXcQ"), null)
  assert.equal(parseSoundtrack("hello there"), null)
  assert.equal(parseSoundtrack(""), null)
  assert.deepEqual(parseSoundtrack("https://media.example/song.MP3?token=test"), { audio: "https://media.example/song.MP3?token=test" })
  assert.equal(parseSoundtrack("http://media.example/song.mp3"), null)
  assert.equal(parseSoundtrack("https://user:pass@media.example/song.mp3"), null)
})

test("slang: real candidates in, invented answers out", async () => {
  const { slangCandidates, applySlang } = await import("../lib/slang.ts")
  const msgs = Array.from({ length: 40 }, (_, i) => ({ at: i * 6e4, day: "2025-01-01", hour: 10, who: (i % 2) as 0 | 1, text: i % 2 ? `omo the thing is ${i} sha` : `you know abeg wait for me ${i} https://x.com/abc` }))
  const inp = slangCandidates(msgs, ["Ada", "Ben"])
  const terms = inp.candidates.map(c => c.term)
  assert.ok(terms.includes("omo") && terms.includes("abeg") && terms.includes("sha"))
  assert.ok(!terms.includes("you") && !terms.includes("the") && !terms.includes("https"))
  const omo = inp.candidates.find(c => c.term === "omo")!
  assert.deepEqual(omo.n, [0, 20])
  const r = applySlang(inp, {
    slang: [
      { term: "omo", meaning: "An exclamation, like wow.", examples: [omo.examples[0].id] },
      { term: "made-up", meaning: "Not in the chat.", examples: [0] },
      { term: "abeg", meaning: "", examples: [0] },
    ],
    patterns: ["They mix Pidgin and English.", "Ben says omo 20 times."],
  })
  assert.deepEqual(r.slang.map(s => s.term), ["omo"])
  assert.equal(r.slang[0].who, 1)
  assert.deepEqual(r.slang[0].n, [0, 20]) // counts from the chat, not the AI
  assert.ok(msgs.some(m => m.text === r.slang[0].uses[0].text)) // verbatim quote
  assert.deepEqual(r.patterns, ["They mix Pidgin and English."]) // numbers are dropped
})

test("highlights: one exchange, never across a removed photo; codes aren't 'unhinged'", async () => {
  const { findHighlights } = await import("../lib/generic.ts")
  const t0 = Date.UTC(2025, 0, 1, 10)
  const m = (min: number, who: 0 | 1, text: string, cut = false) => ({ at: t0 + min * 6e4, day: "2025-01-01", hour: 10, who, text, ...(cut ? { cut } : {}) })
  const ms = [
    m(0, 0, "are you coming to the thing later?"), m(1, 1, "my landlord just knocked on my door wearing a cape"),
    m(2, 0, "😂😂😂😂 a cape??"), m(3, 0, "😂😂😂"), m(4, 1, "unrelated: buy bread"),
    m(60, 1, "look at this"), m(61, 0, "😂😂😂😂😂", true), // laughing at a photo we can't see
    m(120, 1, "GAD7I7D2VFK4L6OFDE3ZNRF6MPMDS6Y3WLANYGMZTFSSKJQR5C"),
  ]
  const hs = findHighlights(ms, ["Ada", "Ben"])
  const funny = hs.filter(h => h.kind === "funny")
  assert.equal(funny.length, 1)
  assert.equal(funny[0].lines.find(l => l.key)!.text, "my landlord just knocked on my door wearing a cape")
  assert.ok(!funny[0].lines.some(l => l.text.includes("buy bread"))) // the answer ends the excerpt
  assert.ok(!hs.some(h => h.kind === "unhinged"))
})

test("love: 'they will love you' is not an I-love-you", async () => {
  const { findHighlights } = await import("../lib/generic.ts")
  const t = (min: number, who: 0 | 1, text: string) => ({ at: min * 6e4, day: "2025-01-01", hour: 10, who, text })
  const ms = [t(0, 0, "hi"), t(1, 1, "They will love you even more"), t(2, 0, "ok"), t(3, 1, "night"), t(4, 0, "I love you"), t(5, 1, "love you too")]
  const love = findHighlights(ms, ["A", "B"]).find(h => h.kind === "love")!
  assert.equal(love.lines.find(l => l.key)!.text, "I love you")
})

test("one-off exchanges are skipped automatically and legacy excerpts can still be reviewed", async () => {
  const { vetInput, applyVetting } = await import("../lib/vet.ts")
  const messages = [
    { at: Date.UTC(2025, 0, 1, 9), day: "2025-01-01", hour: 9, who: 0, text: "Which entrance should I use?" },
    { at: Date.UTC(2025, 0, 1, 9, 1), day: "2025-01-01", hour: 9, who: 1, text: "Use the side door next to the bakery." },
    { at: Date.UTC(2025, 0, 1, 9, 2), day: "2025-01-01", hour: 9, who: 1, text: "The printer has run out of paper." },
  ]
  const recap = buildRecap(messages, {
    names: ["Ada", "Ben"], mode: "friends", mood: "soft", style: "plum", sections: ["highlights"],
    title: "Wrapped", range: ["2025-01-01", "2025-01-01"], closing: "", excluded: 0,
  })
  assert.equal(recap.highlights.length, 0)
  recap.highlights = (await import("../lib/generic.ts")).findHighlights(messages, ["Ada", "Ben"])
  assert.equal(recap.highlights.length, 1)
  const [highlight] = recap.highlights
  assert.equal(highlight.kind, "everyday")
  assert.deepEqual(highlight.lines.map(l => l.text), messages.slice(0, 2).map(m => m.text))
  const spare = { ...highlight, id: "another" }
  const input = vetInput([spare], recap)
  assert.deepEqual(input.excerpts.map(e => e.id), [highlight.id, spare.id])
  const partial = applyVetting(recap, [spare], input, { items: [{ id: spare.id, coherent: true, fits: true, score: 10 }] })
  assert.deepEqual(partial.highlights, [highlight])
  const checked = applyVetting(recap, [spare], input, { items: [{ id: highlight.id, coherent: true, fits: true, context: "Finding the entrance beside the bakery." }] })
  assert.equal(checked.highlights[0].note, highlight.note)
  assert.deepEqual(checked.highlights[0].lines, highlight.lines)
  const later = { ...spare, lines: spare.lines.map(l => ({ ...l, at: l.at + 86_400_000 })) }
  const ranked = applyVetting(recap, [later], input, { items: [
    { id: highlight.id, coherent: true, fits: true, score: 5 },
    { id: later.id, coherent: true, fits: true, score: 9 },
  ] })
  assert.deepEqual(ranked.highlights, [later])
  const differentKind = { ...later, kind: "funny" as const }
  assert.deepEqual(applyVetting(recap, [differentKind], input, { items: [
    { id: highlight.id, coherent: false },
    { id: later.id, coherent: true, fits: true, score: 9 },
  ] }).highlights, [differentKind])
})

test("amebo: gossip stretches counted; AI can veto but never write quotes", async () => {
  const { findAmebo } = await import("../lib/amebo.ts")
  const { applyVetting } = await import("../lib/vet.ts")
  const lines: [0 | 1, string][] = [[0, "did you hear about Tolu"], [1, "no what happened"], [0, "apparently she quit"], [1, "she said she was staying!"], [0, "the audacity"], [1, "wahala"], [0, "anyway"]]
  const ms = lines.map(([who, text], i) => ({ at: i * 6e4, day: "2025-02-02", hour: 9, who, text }))
  const am = findAmebo(ms)
  assert.equal(am.sessions, 1)
  assert.deepEqual(am.starters, [1, 0])
  assert.ok(am.excerpts[0].lines.every(l => ms.some(m => m.text === l.text)))
  const recap = { highlights: [], amebo: am } as never
  const input = { excerpts: [{ id: am.excerpts[0].id, kind: "amebo" as const, lines: [] }] }
  const kept = applyVetting(recap, [], input, { items: [{ id: am.excerpts[0].id, coherent: true, fits: true, score: 8, about: "Tolu" }] })
  assert.equal(kept.amebo!.excerpts[0].about, "Tolu")
  const vetoed = applyVetting(recap, [], input, { items: [{ id: am.excerpts[0].id, coherent: false, fits: true, score: 8, about: "her" }] })
  assert.equal(vetoed.amebo!.excerpts.length, 0)
  const pronoun = applyVetting(recap, [], input, { items: [{ id: am.excerpts[0].id, coherent: true, fits: true, score: 8, about: "her" }] })
  assert.equal(pronoun.amebo!.excerpts[0].about, undefined)
})

test("slang phrase: the word in its real sentence", async () => {
  const { phrase } = await import("../lib/slang.ts")
  assert.deepEqual(phrase("Eyyaaa sorry, that's bad", "eyya"), { lead: false, pre: "", word: "Eyyaaa", post: " sorry, that's bad", trail: false })
  assert.equal(phrase("I am fine. So you no go come abi? Okay", "abi")!.pre, "So you no go come ")
  assert.equal(phrase("nothing here", "sha"), null)
})

test("chat observations require distinct sampled exchanges and samples stop at media", async () => {
  const { applySlang, chatSamples } = await import("../lib/slang.ts")
  const ms = ["How was the drive today?", "I got home just before the rain.", "How was the train ride?", "Made it back with time to spare."].map((text, i) => ({
    text, at: i * 60_000, day: "2025-01-01", hour: 0, who: i % 2, cut: i === 2,
  }))
  const samples = chatSamples(ms)
  assert.deepEqual(samples.map(s => [s.id, s.lines.length]), [[0, 2], [2, 2]])
  const { patterns } = applySlang({ names: ["A", "B"], candidates: [], samples }, {
    patterns: [
      { observation: "Trips prompt a check-in about getting home.", evidence: [0, 2] },
      { observation: "This cites the same exchange twice.", evidence: [0, 0] },
      { observation: "This cites an invented exchange.", evidence: [0, 42] },
    ],
  })
  assert.deepEqual(patterns, ["Trips prompt a check-in about getting home."])
})
