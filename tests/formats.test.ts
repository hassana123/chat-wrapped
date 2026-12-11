import { test } from "node:test"
import assert from "node:assert/strict"
import { readConversations, parseCsv } from "../lib/formats.ts"
import { cleanMessages, senders } from "../lib/whatsapp.ts"

process.env.TZ = "UTC" // wall-clock conversion is then the identity, so times are predictable

test("CSV imports text timestamps exported as Unix seconds or milliseconds", () => {
  const [{ raws }] = readConversations([{
    name: "Messages.csv",
    text: "timestamp,sender,message\n1735722000,Ada,Where are we meeting?\n1735722060000,Ben,At the bakery",
  }])
  assert.deepEqual(raws.map(r => r.at), [Date.UTC(2025, 0, 1, 9), Date.UTC(2025, 0, 1, 9, 1)])
})

const texts = (files: { name: string; text: string }[]) => {
  const [c] = readConversations(files)
  const ppl = senders(c.raws).map(p => p.name)
  return { c, ms: cleanMessages(c.raws, [ppl[0], ppl[1]]), ppl }
}

test("Telegram result.json: rich text joined, service and media records removed", () => {
  const j = { name: "Ada", type: "personal_chat", id: 1, messages: [
    { id: 1, type: "service", date: "2025-01-01T09:00:00", actor: "Ben", action: "phone_call" },
    { id: 2, type: "message", date: "2025-01-01T09:01:00", from: "Ben", text: ["see ", { type: "bold", text: "this" }] },
    { id: 3, type: "message", date: "2025-01-01T09:02:00", from: "Ada", text: "nice caption", photo: "photos/1.jpg" },
    { id: 4, type: "message", date: "2025-01-01T21:03:00", from: "Ada", text: "lol ok" },
  ] }
  const { c, ms } = texts([{ name: "result.json", text: JSON.stringify(j) }])
  assert.equal(c.source, "Telegram")
  assert.deepEqual(ms.map(m => m.text), ["see this", "lol ok"])
  assert.equal(ms[1].hour, 21)
})

test("Instagram / Messenger: parts merged, Meta's broken emoji fixed, oldest first", () => {
  const latin1 = (s: string) => String.fromCharCode(...new TextEncoder().encode(s))
  const p1 = { participants: [{ name: "Ada" }, { name: "Ben" }], title: "Ben", messages: [
    { sender_name: "Ben", timestamp_ms: Date.UTC(2025, 0, 2, 10), content: latin1("haha 😂") },
    { sender_name: "Ada", timestamp_ms: Date.UTC(2025, 0, 2, 9), content: "morning", photos: [{ uri: "x" }] },
  ] }
  const p2 = { participants: p1.participants, title: "Ben", messages: [
    { sender_name: "Ada", timestamp_ms: Date.UTC(2025, 0, 1, 8), content: "hi" },
    { sender_name: "Ben", timestamp_ms: Date.UTC(2025, 0, 1, 8, 5), content: "Liked a message" },
  ] }
  const dir = "your_instagram_activity/messages/inbox/ben_123/"
  const { c, ms } = texts([{ name: dir + "message_1.json", text: JSON.stringify(p1) }, { name: dir + "message_2.json", text: JSON.stringify(p2) }])
  assert.equal(c.source, "Instagram")
  assert.equal(c.label, "Ben")
  assert.deepEqual(ms.map(m => m.text), ["hi", "haha 😂"])
})

test("Discord exporter JSON and CSV", () => {
  const j = { channel: { name: "ada-and-ben" }, messages: [
    { timestamp: "2025-03-01T10:00:00+00:00", author: { name: "ada" }, content: "yo", type: "Default", attachments: [] },
    { timestamp: "2025-03-01T10:01:00+00:00", author: { name: "ben", nickname: "Ben" }, content: "pic", type: "Default", attachments: [{ url: "x" }] },
    { timestamp: "2025-03-01T10:02:00+00:00", author: { name: "ben", nickname: "Ben" }, content: "hey, \"you\"", type: "Reply", attachments: [] },
  ] }
  assert.deepEqual(texts([{ name: "dm.json", text: JSON.stringify(j) }]).ms.map(m => m.text), ["yo", "hey, \"you\""])
  const csv = 'AuthorID,Author,Date,Content,Attachments,Reactions\n1,ada,2025-03-01 10:00:00,"hello, you",,\n2,ben,2025-03-01 10:01:00,"multi\nline",,\n2,ben,2025-03-01 10:02:00,,img.png,\n'
  const { c, ms } = texts([{ name: "dm.csv", text: csv }])
  assert.equal(c.source, "CSV")
  assert.deepEqual(ms.map(m => m.text), ["hello, you", "multi\nline"])
  assert.deepEqual(parseCsv('a,"b ""q"""\n')[0], ["a", 'b "q"'])
})

test("Snapchat chat_history.json: one conversation per friend", () => {
  const j = { "ben": [
    { From: "ben", "Media Type": "TEXT", Created: "2025-02-01 10:00:00 UTC", Content: "sup", IsSender: false },
    { From: "ada", "Media Type": "TEXT", Created: "2025-02-01 10:01:00 UTC", Content: "nm", IsSender: true },
    { From: "ben", "Media Type": "MEDIA", Created: "2025-02-01 10:02:00 UTC", Content: null, IsSender: false },
  ] }
  const { c, ms, ppl } = texts([{ name: "json/chat_history.json", text: JSON.stringify(j) }])
  assert.equal(c.source, "Snapchat")
  assert.deepEqual(ppl.sort(), ["Me", "ben"])
  assert.deepEqual(ms.map(m => m.text), ["sup", "nm"])
})

test("SMS Backup & Restore XML, LINE text and multi-chat exports", () => {
  const xml = `<?xml version='1.0'?><smses count="3"><sms address="+2348000000001" date="${Date.UTC(2025, 4, 1, 12)}" type="1" body="Hi &amp; hello" contact_name="Ben" /><sms address="+2348000000001" date="${Date.UTC(2025, 4, 1, 12, 1)}" type="2" body="hey" contact_name="Ben" /><mms address="+2348000000001" date="${Date.UTC(2025, 4, 1, 12, 2)}" msg_box="1" /></smses>`
  const sms = texts([{ name: "sms.xml", text: xml }])
  assert.equal(sms.c.label, "Ben")
  assert.deepEqual(sms.ms.map(m => m.text), ["Hi & hello", "hey"])
  const line = "[LINE] Chat with Ben\nSaved on: 2025/06/01 10:00\n\n2025/05/31(Sat)\n09:15\tBen\tmorning\n09:16\tAda\tgood\nmorning to you\n09:17\tBen\t[Sticker]\n"
  const l = texts([{ name: "[LINE] Chat with Ben.txt", text: line }])
  assert.equal(l.c.source, "LINE")
  assert.deepEqual(l.ms.map(m => m.text), ["morning", "good\nmorning to you"])
  const tg = { chats: { list: [
    { name: "Ben", messages: [{ type: "message", date: "2025-01-01T09:00:00", from: "Ben", text: "a" }, { type: "message", date: "2025-01-01T09:01:00", from: "Ada", text: "b" }] },
    { name: "Cy", messages: [{ type: "message", date: "2025-01-01T09:00:00", from: "Cy", text: "c" }, { type: "message", date: "2025-01-01T09:01:00", from: "Ada", text: "d" }] },
  ] } }
  assert.deepEqual(readConversations([{ name: "result.json", text: JSON.stringify(tg) }]).map(c => c.label), ["Ben", "Cy"])
})

test("WhatsApp still reads as before", () => {
  const { c, ms } = texts([{ name: "WhatsApp Chat with Ben.txt", text: "[03/02/2025, 9:05:11\u202fPM] Ann: hi\n[13/02/2025, 7:00:00\u202fAM] Bo: yo" }])
  assert.equal(c.source, "WhatsApp")
  assert.equal(c.label, "Ben")
  assert.equal(ms.length, 2)
})
