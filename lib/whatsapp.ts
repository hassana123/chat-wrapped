// Generic WhatsApp export parser for the public generator. Handles iPhone
// (`[31/12/2024, 9:41:02 PM] Name: hi`) and Android (`31/12/2024, 21:41 - Name: hi`)
// exports, day-first or month-first dates, 12- or 24-hour clocks.
// Times are the wall-clock times in the file, stored as UTC.

export type DateOrder = "dmy" | "mdy" | "ymd"
export type Raw = { at: number; sender: string; body: string; system: boolean; media?: boolean; id?: string; replyTo?: string }
/** cut: a photo, voice note, sticker or other removed record came right before this text. */
export type Msg = { at: number; day: string; hour: number; who: number; text: string; cut?: boolean; ids?: string[]; repliesTo?: string[] }
export type MessageOrigin = { side: "first" | "second"; record: number; at: number }

const HEADER = /^[‎‏﻿]*\[?(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?[\s  ]*([AaPp]\.?\s?[Mm]\.?)?\]?\s*(?:[-–]\s+)?(.*)$/

/** Media placeholders in any position, in the languages WhatsApp most often exports in English. */
const OMISSION = /\b(?:image|photo|video|audio|voice (?:message|note)|video note|sticker|gif|document|contact card|media|file|attachment)\s+omitted\b|<attached:\s|<media omitted>|\(file attached\)|<\w+ omitted>|^null$/im
// Notices WhatsApp writes under a person's name. Matched against the whole message only, so
// ordinary texts that merely mention "left" or "deleted" are kept.
const NOTICE = /^(?:this message was deleted\.?|you deleted this message\.?|deleted message|waiting for this message\.?.*|(?:missed |silenced )?(?:voice|video|group voice|group video) call(?:,.*)?|call failed|no answer|live location shared|location: https?:\S+|poll:[\s\S]*|you received a message, but your version.*|this message was edited|view once (?:photo|video|voice message))$/i

export function detectOrder(raw: string): { order: DateOrder; ambiguous: boolean } {
  let dmy = 0, mdy = 0, ymd = 0
  for (const line of raw.split(/\r\n|\n|\r/, 6000)) {
    const m = HEADER.exec(line)
    if (!m) continue
    if (m[1].length === 4) ymd++
    else if (+m[1] > 12) dmy++
    else if (+m[2] > 12) mdy++
  }
  if (ymd) return { order: "ymd", ambiguous: false }
  if (dmy || mdy) return { order: dmy >= mdy ? "dmy" : "mdy", ambiguous: false }
  return { order: "dmy", ambiguous: true }
}

export function parseExport(raw: string, order: DateOrder): Raw[] {
  const out: Raw[] = []
  let cur: Raw | null = null
  for (const line of raw.replace(/^﻿/, "").split(/\r\n|\n|\r/)) {
    const m = HEADER.exec(line)
    if (!m) { if (cur) cur.body += "\n" + line; continue }
    const [, a, b, c, h, mi, s, ap, rest] = m
    const [y, mo, d] = order === "ymd" ? [+a, +b, +c] : order === "dmy" ? [+c, +b, +a] : [+c, +a, +b]
    const year = y < 100 ? 2000 + y : y
    let hour = +h
    if (ap) hour = (hour % 12) + (/p/i.test(ap) ? 12 : 0)
    const at = Date.UTC(year, mo - 1, d, hour, +mi, +(s ?? 0))
    if (Number.isNaN(at) || mo > 12 || d > 31) { if (cur) cur.body += "\n" + line; continue }
    const sm = /^([^:\n]{1,60}?):(?:\s|$)([\s\S]*)$/.exec(rest)
    cur = sm ? { at, sender: sm[1].replace(/[‎‏]/g, "").trim(), body: sm[2], system: false } : { at, sender: "", body: rest, system: true }
    out.push(cur)
  }
  return out
}

/**
 * A group's name, from WhatsApp's own notices ("Ada created group “Lagos Crew”",
 * "Ben changed the group name from “A” to “B”", Android's "changed the subject").
 * The latest one wins, since that's what the group is called now.
 */
export function groupName(raws: Raw[]): string | null {
  const re = /(?:created group|(?:changed|updated) (?:the |this group's )?(?:subject|group name|name)(?: from [“"«].*?[”"»])? to)\s*[“"«](.+?)[”"»]/i
  for (let i = raws.length - 1; i >= 0; i--) {
    const m = re.exec(raws[i].body.replace(/[‎‏]/g, ""))
    if (m && m[1].trim()) return m[1].trim().slice(0, 60)
  }
  return null
}

export function isText(r: Raw) {
  if (r.system || r.media || !r.sender) return false // media records go entirely, caption included
  if (!r.body.replace(/[‎‏\s]/g, "")) return false // album headers
  if (OMISSION.test(r.body)) return false // the whole record, caption included
  if (/^‎/.test(r.body)) return false // WhatsApp's own notices
  return !NOTICE.test(r.body.replace(/[‎‏]/g, "").trim())
}

/**
 * The same person written two ways: "~ Ada" and "Ada" (WhatsApp's "~" marks a name from their own
 * profile), "+234 801 234 5678" and "+2348012345678". Variants with the same key are one sender,
 * named as the most common spelling. Different names are never merged.
 */
export function mergeSenderVariants(raws: Raw[]): { merged: [from: string, to: string][] } {
  const key = (n: string) => { const d = n.replace(/\D/g, ""); return d.length >= 7 && d.length >= n.replace(/[\s+()-]/g, "").length - 1 ? `#${d}` : n.toLowerCase().replace(/^~\s*/, "").replace(/[^\p{L}\p{N}]+/gu, "") }
  const count = new Map<string, number>()
  for (const r of raws) if (r.sender) count.set(r.sender, (count.get(r.sender) ?? 0) + 1)
  const groups = new Map<string, string[]>()
  for (const n of count.keys()) { const k = key(n); if (k.length >= 2) groups.set(k, [...(groups.get(k) ?? []), n]) }
  const to = new Map<string, string>()
  for (const names of groups.values()) if (names.length > 1) {
    const main = names.sort((a, b) => count.get(b)! - count.get(a)! || a.length - b.length)[0]
    for (const n of names) if (n !== main) to.set(n, main)
  }
  if (to.size) for (const r of raws) { const m = r.sender && to.get(r.sender); if (m) r.sender = m }
  return { merged: [...to] }
}

export function senders(raws: Raw[]) {
  const m = new Map<string, number>()
  for (const r of raws) if (isText(r)) m.set(r.sender, (m.get(r.sender) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }))
}

/** Texts between the two chosen people, with media, calls, deletions and notices removed. */
/** Texts from the chosen people only; `who` is their index in `people`. Anyone else counts as removed. */
export function cleanMessages(raws: Raw[], people: string[]): Msg[]
export function cleanMessages(raws: Raw[], people: string[], origin: (record: number, at: number) => MessageOrigin): (Msg & { origins: MessageOrigin[] })[]
export function cleanMessages(raws: Raw[], people: string[], origin?: (record: number, at: number) => MessageOrigin) {
  const out: (Msg & { origins?: MessageOrigin[] })[] = []
  let cut = false
  for (let i = 0; i < raws.length; i++) {
    const r = raws[i]
    if (!isText(r)) { cut = true; continue }
    const who = people.indexOf(r.sender)
    if (who < 0) { cut = true; continue }
    const text = r.body.replace(/\s*‎?<This message was edited>\s*$/i, "").replace(/[‎‏]/g, "").trim()
    if (!text) { cut = true; continue }
    const d = new Date(r.at)
    out.push({ at: r.at, day: d.toISOString().slice(0, 10), hour: d.getUTCHours(), who, text, ...(cut ? { cut } : {}), ...(r.id ? { ids: [r.id] } : {}), ...(r.replyTo ? { repliesTo: [r.replyTo] } : {}), ...(origin ? { origins: [origin(i, r.at)] } : {}) })
    cut = false
  }
  return out
}
