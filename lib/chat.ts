// Parses an iOS WhatsApp export (`[dd/mm/yyyy, h:mm:ss AM] Name: text`) into
// records, then keeps only genuine texts between the two people.
// Times are the wall-clock times printed in the export, stored as UTC so that
// date/hour maths never shifts with the viewer's timezone.

export type Person = "Hassana" | "Assad"
export const PEOPLE: Person[] = ["Hassana", "Assad"]

export type Kind = "text" | "media" | "attachment" | "call" | "deleted" | "system"
export type ChatRecord = { at: number; sender: Person | null; body: string; line: number; kind: Kind }
export type Text = { at: number; day: string; hour: number; sender: Person; text: string; line: number }

const HEADER =
  /^[‎‏﻿]*\[(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?[\s  ]*([AaPp][Mm])?\]\s([^:]{1,60}):(?:\s|$)(.*)$/

// Any omitted-media marker anywhere in a record (before or after a caption)
// removes the whole record: images, videos, GIFs, audio, voice notes,
// stickers, documents, contact cards, albums and other attachments.
const OMISSION =
  /\b(?:image|photo|video|audio|voice (?:message|note)|video note|sticker|gif|document|contact card|media|file|attachment)\s+omitted\b|<attached:\s|<media omitted>|<\w+ omitted>/i
const CALL = /^(?:missed |silenced )?(?:voice|video|group voice|group video) call\b|^call failed\b|updated .* call\b/i
const DELETED = /^(?:this message was deleted|you deleted this message)\.?$/i

export function identify(name: string): Person | null {
  const n = name.replace(/[‎‏]/g, "").trim().toLowerCase()
  if (n === "hassana abdullahi" || n === "hassana") return "Hassana"
  if (n === "assad") return "Assad"
  return null
}

export function parseRecords(raw: string): ChatRecord[] {
  const lines = raw.replace(/^﻿/, "").split(/\r\n|\n|\r/)
  const records: ChatRecord[] = []
  let current: ChatRecord | null = null
  for (let i = 0; i < lines.length; i++) {
    const m = HEADER.exec(lines[i])
    if (!m) {
      if (current) current.body += "\n" + lines[i]
      continue
    }
    const [, d, mo, y, h, mi, s, ap, name, body] = m
    const year = y.length === 2 ? 2000 + Number(y) : Number(y)
    let hour = Number(h)
    if (ap) hour = (hour % 12) + (ap.toLowerCase() === "pm" ? 12 : 0)
    const at = Date.UTC(year, Number(mo) - 1, Number(d), hour, Number(mi), Number(s ?? 0))
    current = { at, sender: identify(name), body, line: i + 1, kind: "text" }
    records.push(current)
  }
  for (const r of records) r.kind = classify(r.body)
  return records
}

export function classify(body: string): Kind {
  if (!body.replace(/[‎‏\s]/g, "")) return "attachment" // album headers carry no text
  if (OMISSION.test(body)) return "media"
  const plain = body.replace(/[‎‏]/g, "").trim()
  if (DELETED.test(plain)) return "deleted"
  // WhatsApp prefixes its own notices (calls, pins, encryption, locations…) with U+200E.
  if (/^‎/.test(body)) return CALL.test(plain) ? "call" : "system"
  return "text"
}

export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)

export function cleanTexts(records: ChatRecord[]): Text[] {
  const texts: Text[] = []
  for (const r of records) {
    if (r.kind !== "text" || !r.sender) continue
    const text = r.body
      .replace(/\s*‎?<This message was edited>\s*$/i, "")
      .replace(/[‎‏]/g, "")
      .trim()
    if (!text) continue
    texts.push({ at: r.at, day: dayOf(r.at), hour: new Date(r.at).getUTCHours(), sender: r.sender, text, line: r.line })
  }
  // Keep the export's own order: it is the reading order, even where a
  // timestamp is a second or two behind the line before it.
  return texts
}
