import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { analyze } from "../lib/analyze.ts"
import { classify, cleanTexts, parseRecords } from "../lib/chat.ts"
import { EXCHANGES } from "../lib/curation.ts"

const LRM = "\u200e", NB = "\u202f"
const line = (d: string, t: string, who: string, body: string, lrm = false) => `${lrm ? LRM : ""}[${d}, ${t}${NB}PM] ${who}: ${body}`

test("omitted media is removed with its caption, before or after the marker", () => {
  for (const body of [`${LRM}image omitted`, `Look at this ${LRM}image omitted`, `${LRM}sticker omitted`, `${LRM}audio omitted`,
    `${LRM}video omitted`, `${LRM}GIF omitted`, `${LRM}Contact card omitted`, `Exhibit 2 ${LRM}image omitted`,
    `${LRM}JOP_1.jpg ${LRM}document omitted`, `caption first\n${LRM}image omitted`, ""])
    assert.notEqual(classify(body), "text", JSON.stringify(body))
})

test("calls, deleted messages and WhatsApp notices are excluded; ordinary text is kept", () => {
  assert.equal(classify(`${LRM}Voice call, ${LRM}12 min`), "call")
  assert.equal(classify(`${LRM}Missed voice call, ${LRM}Tap to call back`), "call")
  assert.equal(classify(`${LRM}This message was deleted.`), "deleted")
  assert.equal(classify(`${LRM}You deleted this message.`), "deleted")
  assert.equal(classify(`${LRM}Assad pinned a message.`), "system")
  assert.equal(classify(`${LRM}Location: https://maps.google.com/?q=1,2`), "system")
  assert.equal(classify("I have deleted it"), "text")
  assert.equal(classify("Voice call me later"), "text")
})

test("multiline texts, edits, repeats and period boundaries", () => {
  const raw = [
    `${LRM}[09/09/2025, 11:59:59${NB}PM] Assad: ${LRM}Messages and calls are end-to-end encrypted.`,
    line("09/09/2025", "11:59:00", "Hassana Abdullahi", "line one"),
    "line two",
    line("10/09/2025", "12:00:01", "Assad", "Okay"),
    line("10/09/2025", "12:00:02", "Assad", "Okay"),
    line("10/09/2025", "12:01:00", "Assad", `fixed ${LRM}<This message was edited>`),
    line("10/09/2025", "12:02:00", "Assad", ""),
    line("10/09/2025", "12:02:00", "Assad", `${LRM}image omitted`, true),
  ].join("\r\n")
  const texts = cleanTexts(parseRecords(raw))
  assert.deepEqual(texts.map(t => t.text), ["line one\nline two", "Okay", "Okay", "fixed"])
  assert.equal(texts[0].day, "2025-09-09")
  assert.equal(texts[0].hour, 23)
  assert.equal(texts[1].day, "2025-09-10")
})

const CHAT = new URL("../data/_chat.txt", import.meta.url)

test("real archive: numbers agree with an independent count", { skip: !existsSync(CHAT) }, () => {
  const raw = readFileSync(CHAT, "utf8")
  const s = analyze(raw)
  // Independent pass: split the raw file on record headers, then apply the rules to each whole record.
  const rows = raw.split(/\r?\n(?=\u200e?\[\d\d\/\d\d\/\d{4}, )/).map(r => /^\u200e?\[(\d\d)\/(\d\d)\/(\d{4}), [^\]]+\] (Assad|Hassana Abdullahi):(?: |$)([\s\S]*)$/.exec(r)).filter(m => m !== null)
  assert.equal(rows.length, s.source.records)
  const kept = rows.filter(m => m[5].trim() && !m[5].startsWith(LRM) && !/ omitted\b/.test(m[5]))
  assert.equal(kept.length, s.source.texts)
  const iso = (m: RegExpMatchArray) => `${m[3]}-${m[2]}-${m[1]}`
  const rel = s.relationship, pre = s.prequel
  assert.equal(rel.texts + pre.texts, s.source.texts)
  assert.equal(rel.byPerson.Hassana + rel.byPerson.Assad, rel.texts)
  assert.equal(rel.from, "2025-09-10")
  assert.equal(rel.to, "2026-12-10")
  assert.equal(pre.to, "2025-09-09")
  assert.equal(kept.filter(m => iso(m) >= "2025-09-10").length, rel.texts)
  assert.equal(kept.filter(m => iso(m) >= "2025-09-10" && m[4] === "Assad").length, rel.byPerson.Assad)
  assert.equal(rel.streak.length, rel.calendarDays)
  assert.equal(s.missing.length, 0, `unverified exchanges: ${s.missing.join(", ")}`)
  assert.equal(s.source.excluded.media + s.source.excluded.attachment + s.source.excluded.call + s.source.excluded.deleted + s.source.excluded.system + s.source.texts, s.source.records)
})

test("real archive: every quoted line is verbatim, correctly attributed and dated", { skip: !existsSync(CHAT) }, () => {
  const raw = readFileSync(CHAT, "utf8").replace(/\r\n/g, "\n")
  const s = analyze(raw)
  for (const spec of EXCHANGES) {
    const ex = s.exchanges[spec.id]
    assert.ok(ex, spec.id)
    assert.equal(ex.lines.length, spec.lines.length)
    assert.equal(ex.lines.filter(l => l.key).length, 1, `${spec.id} highlights one line`)
    for (const l of ex.lines) {
      const d = new Date(l.at)
      const stamp = `[${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}, `
      const name = l.sender === "Hassana" ? "Hassana Abdullahi" : "Assad"
      const first = l.text.split("\n")[0]
      assert.ok(raw.split("\n").some(r => r.startsWith(stamp) && r.includes(`] ${name}: `) && r.includes(first)), `${spec.id}: ${first}`)
      assert.ok(Math.abs(d.getTime() - Date.parse(spec.date)) < 2 * 864e5)
    }
  }
})

test("preview timing: 60 s of actual playback, 4 s fade, pauses don't count", async () => {
  const { fadeLevel, tick, PREVIEW_MS } = await import("../lib/preview.ts")
  assert.equal(fadeLevel(0), 1)
  assert.equal(fadeLevel(56_000), 1)
  assert.equal(fadeLevel(58_000), 0.5)
  assert.equal(fadeLevel(60_000), 0)
  let e = 0
  for (let i = 0; i < 50; i++) e = tick(e, 1000, true).elapsed
  for (let i = 0; i < 30; i++) e = tick(e, 1000, false).elapsed // paused: no change
  assert.equal(e, 50_000)
  assert.equal(tick(e, 9_999, true).advance, false)
  assert.equal(tick(e, 10_000, true).advance, true)
  assert.equal(PREVIEW_MS, 60_000)
})

test("habits: sorry, check-ins, openers and closers on the real archive", { skip: !existsSync(new URL("../data/_chat.txt", import.meta.url)) }, () => {
  const h = analyze(readFileSync(new URL("../data/_chat.txt", import.meta.url), "utf8")).habits
  assert.deepEqual(h.sorry.all, { Hassana: 400, Assad: 319 })
  assert.deepEqual(h.sorry.sympathy, { Hassana: 234, Assad: 132 })
  assert.deepEqual(h.sorry.apology, { Hassana: 21, Assad: 54 })
  assert.equal(h.checkIns.Hassana, 277); assert.equal(h.checkIns.Assad, 112)
  assert.deepEqual(h.firstOfDay, { Hassana: 307, Assad: 151 })
  assert.deepEqual(h.lastOfDay, { Hassana: 184, Assad: 274 })
  assert.equal(h.firstOfDay.Hassana + h.firstOfDay.Assad, h.days)
  assert.deepEqual(h.longest, { sender: "Hassana", day: "2026-11-05", words: 981 })
})

test("habits: sympathy and false 'my bad's are not apologies", () => {
  const at = (i: number) => `[${String(10 + i).padStart(2, "0")}/09/2025, 9:00:00 AM]`
  const lines = ["Eyya sorry", "Sorry about that", "My bad memory has struck again", "Apologies accepted", "My bad", "I am sorry", "sorry I slept off"]
  const raw = lines.map((t, i) => `${at(i)} Assad: ${t}`).join("\n") + `\n${at(8)} Hassana Abdullahi: ok`
  const h = analyze(raw).habits
  assert.equal(h.sorry.sympathy.Assad, 2)
  assert.equal(h.sorry.apology.Assad, 3)
})
