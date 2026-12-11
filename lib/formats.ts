// Reads chat exports from many apps into one shape (Raw records), so the rest
// of the generator doesn't care where a chat came from. Supported:
//   WhatsApp (.txt / .zip), Telegram (result.json), Instagram & Facebook
//   Messenger (message_N.json, Meta's "Download your information"),
//   Discord (DiscordChatExporter .json / .csv), Snapchat (chat_history.json),
//   SMS / iMessage via "SMS Backup & Restore" (.xml), LINE (.txt) and any
//   CSV with date, sender and message columns.
// Times become the wall-clock time where the chat was read (stored as UTC),
// matching how WhatsApp exports already write them.
// Runs in a Web Worker, so no DOM APIs (DOMParser) are used.
import { detectOrder, parseExport, type DateOrder, type Raw, groupName } from "./whatsapp.ts"

export type Conversation = { id: string; label: string; source: string; raws: Raw[]; order?: { order: DateOrder; ambiguous: boolean } }
export type InFile = { name: string; text: string }

/** UTC milliseconds → local wall-clock time stored as UTC. */
const wall = (ms: number) => ms - new Date(ms).getTimezoneOffset() * 60_000
/** "2025-01-31 21:40[:05]" (no zone) as wall-clock, or any zoned ISO date converted to wall-clock. */
function when(s: string): number {
  const v = String(s).trim()
  if (/^\d{10}(?:\d{3})?$/.test(v)) return wall(Number(v) * (v.length === 10 ? 1000 : 1))
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return Date.parse(v)
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/.exec(v)
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0))
  const t = Date.parse(v.replace(/ UTC$/, "Z"))
  return Number.isNaN(t) ? NaN : wall(t)
}
/** Meta exports write UTF-8 text as if it were Latin-1 ("ðŸ˜‚" for 😂); this undoes that. */
function fixMeta(s: string) {
  if (!s || /[^\u0000-\u00ff]/.test(s)) return s
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0))) } catch { return s }
}
const xmlText = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, h, n) =>
  d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[n.toLowerCase()])
const sorted = (raws: Raw[]) => raws.filter(r => Number.isFinite(r.at)).sort((a, b) => a.at - b.at)

/* ---------- WhatsApp & LINE (.txt) ---------- */

function fromText(f: InFile, order?: DateOrder): Conversation | null {
  const wa = detectOrder(f.text)
  const raws = parseExport(f.text, order ?? wa.order)
  if (raws.filter(r => r.sender).length >= 2) {
    const label = groupName(raws) ?? /WhatsApp Chat (?:with|-) (.+?)\.txt$/i.exec(f.name)?.[1]?.trim() ?? "WhatsApp chat"
    return { id: f.name, label, source: "WhatsApp", raws, order: wa }
  }
  const line = fromLine(f.text)
  return line.length >= 2 ? { id: f.name, label: /\[LINE\] Chat with (.+?)\.txt$/i.exec(f.name)?.[1] ?? "LINE chat", source: "LINE", raws: line } : null
}

function fromLine(text: string): Raw[] {
  const out: Raw[] = []
  let day: [number, number, number] | null = null
  let cur: Raw | null = null
  for (const line of text.replace(/^\ufeff/, "").split(/\r?\n/)) {
    const d = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/.exec(line)
    if (d && !line.includes("\t")) { day = [+d[1], +d[2], +d[3]]; cur = null; continue }
    const m = /^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\t([^\t]*)\t?(.*)$/.exec(line)
    if (m && day) {
      let h = +m[1]
      if (m[3]) h = (h % 12) + (/p/i.test(m[3]) ? 12 : 0)
      const body = m[5] ?? ""
      cur = { at: Date.UTC(day[0], day[1] - 1, day[2], h, +m[2]), sender: m[4].trim(), body, system: !m[4].trim() || !line.includes("\t", line.indexOf("\t") + 1), media: /^\[(?:Photo|Sticker|Video|File|Voice message|Album|Location|Contact)\]$/i.test(body.trim()) }
      out.push(cur)
    } else if (cur && line && !/^Saved on|^Chat history/i.test(line)) cur.body += "\n" + line
  }
  return out
}

/* ---------- JSON exports ---------- */

type Json = Record<string, unknown>
const isObj = (x: unknown): x is Json => !!x && typeof x === "object" && !Array.isArray(x)
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])

function telegramText(t: unknown): string {
  if (typeof t === "string") return t
  return arr(t).map(p => (typeof p === "string" ? p : isObj(p) ? String(p.text ?? "") : "")).join("")
}
function fromTelegramChat(c: Json, id: string): Conversation {
  const raws: Raw[] = arr(c.messages).filter(isObj).map(m => ({
    at: when(String(m.date ?? "")),
    sender: String(m.from ?? m.actor ?? ""),
    body: telegramText(m.text),
    id: messageId(m.id),
    replyTo: messageId(m.reply_to_message_id),
    system: m.type !== "message",
    media: !!(m.photo || m.file || m.media_type || m.sticker_emoji || m.poll || m.location_information || m.contact_information),
  }))
  return { id, label: String(c.name ?? "Telegram chat"), source: "Telegram", raws: sorted(raws) }
}

function messageId(value: unknown) {
  return typeof value === "string" && value ? value : typeof value === "number" && Number.isSafeInteger(value) ? String(value) : undefined
}

function fromMeta(parts: Json[], id: string, source: string): Conversation {
  const first = parts[0]
  const people = arr(first.participants).filter(isObj).map(p => fixMeta(String(p.name ?? "")))
  const raws: Raw[] = parts.flatMap(p => arr(p.messages)).filter(isObj).map(m => ({
    at: wall(Number(m.timestamp_ms)),
    sender: fixMeta(String(m.sender_name ?? "")),
    body: fixMeta(String(m.content ?? "")),
    system: !!m.is_unsent || m.call_duration !== undefined || (typeof m.type === "string" && m.type !== "Generic" && m.type !== "Share"),
    media: !!(m.photos || m.videos || m.audio_files || m.gifs || m.files || m.sticker || m.share),
  }))
  // Meta writes reactions and notices as text; drop the obvious ones.
  for (const r of raws) if (/^(?:Reacted .+ to your message|Liked a message|.+ reacted .+ to your message|You sent an attachment\.|.+ sent an attachment\.|.+ sent a photo\.)$/i.test(r.body)) r.system = true
  return { id, label: fixMeta(String(first.title ?? "")) || people.join(" & ") || source + " chat", source, raws: sorted(raws) }
}

function fromDiscord(j: Json, id: string): Conversation {
  const raws: Raw[] = arr(j.messages).filter(isObj).map(m => {
    const a = isObj(m.author) ? m.author : {}
    const reference = isObj(m.reference) ? m.reference : undefined
    const channel = isObj(j.channel) ? messageId(j.channel.id) : undefined
    return {
      at: when(String(m.timestamp ?? "")),
      sender: String(a.nickname || a.name || ""),
      body: String(m.content ?? ""),
      id: messageId(m.id),
      replyTo: reference && (!reference.channelId || messageId(reference.channelId) === channel)
        ? messageId(reference.messageId) : undefined,
      system: !!m.type && !/^(?:Default|Reply)$/i.test(String(m.type)),
      media: arr(m.attachments).length > 0 || arr(m.stickers).length > 0,
    }
  })
  const ch = isObj(j.channel) ? String(j.channel.name ?? "") : ""
  return { id, label: ch || "Discord chat", source: "Discord", raws: sorted(raws) }
}

function fromSnapchat(j: Json): Conversation[] {
  const out: Conversation[] = []
  for (const [friend, list] of Object.entries(j)) {
    const items = arr(list).filter(isObj)
    if (!items.length || !items.some(x => "Created" in x)) continue
    const raws: Raw[] = items.map(x => {
      const sent = x.IsSender === true || ("To" in x && !("From" in x))
      const type = String(x["Media Type"] ?? "TEXT").toUpperCase()
      return {
        at: when(String(x.Created ?? "")),
        sender: sent ? "Me" : String(x.From ?? friend),
        body: String(x.Content ?? x.Text ?? ""),
        system: false,
        media: type !== "TEXT",
      }
    })
    out.push({ id: "snap:" + friend, label: /Saved Chat History/i.test(friend) ? "Snapchat chats" : friend, source: "Snapchat", raws: sorted(raws) })
  }
  return out
}

function fromJson(f: InFile): Conversation[] {
  let j: unknown
  try { j = JSON.parse(f.text) } catch { return [] }
  if (!isObj(j)) return []
  if (isObj(j.chats) && Array.isArray(j.chats.list)) return j.chats.list.filter(isObj).map((c, i) => fromTelegramChat(c, `tg:${i}`))
  const msgs = arr(j.messages).filter(isObj)
  if (Array.isArray(j.participants) && msgs.some(m => "sender_name" in m)) return [fromMeta([j], f.name, /instagram|inbox/i.test(f.name) ? "Instagram" : "Messenger")]
  if (msgs.some(m => "author" in m && "timestamp" in m)) return [fromDiscord(j, f.name)]
  if (msgs.some(m => "date" in m && ("from" in m || "actor" in m))) return [fromTelegramChat(j, f.name)]
  return fromSnapchat(j)
}

/* ---------- SMS Backup & Restore (.xml) ---------- */

function fromSmsXml(f: InFile): Conversation[] {
  const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/(\w+)="([^"]*)"/g)].map(m => [m[1], xmlText(m[2])]))
  const threads = new Map<string, Raw[]>()
  const labels = new Map<string, string>()
  for (const m of f.text.matchAll(/<(sms|mms)\b[^>]*?\/?>/g)) {
    const a = attrs(m[0])
    const key = (a.address ?? "").replace(/[^\d+]/g, "") || a.address || "?"
    const known = a.contact_name && a.contact_name !== "(Unknown)" ? a.contact_name : ""
    if (known || !labels.has(key)) labels.set(key, known || a.address || "Them")
    const sent = m[1] === "sms" ? a.type === "2" : a.msg_box === "2"
    const list = threads.get(key) ?? []
    list.push({ at: wall(Number(a.date)), sender: sent ? "Me" : key, body: a.body ?? "", system: false, media: m[1] === "mms" })
    threads.set(key, list)
  }
  return [...threads].map(([k, raws]) => {
    const label = labels.get(k) ?? k
    const sender = label === "Me" ? k : label
    return { id: "sms:" + k, label, source: "SMS", raws: sorted(raws.map(r => ({ ...r, sender: r.sender === k ? sender : r.sender }))) }
  })
}

/* ---------- CSV (Discord exporter, iMessage tools, spreadsheets) ---------- */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], field = "", q = false
  const s = text.replace(/^\ufeff/, "")
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++ } else q = false } else field += c
    } else if (c === '"') q = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(field); rows.push(row); row = []; field = "" }
    else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter(r => r.some(x => x.trim()))
}

function fromCsv(f: InFile): Conversation | null {
  const rows = parseCsv(f.text)
  if (rows.length < 3) return null
  const head = rows[0].map(h => h.trim().toLowerCase())
  const col = (re: RegExp) => head.findIndex(h => re.test(h))
  const d = col(/^(?:date|time|timestamp|date ?time|sent|created)/), s = col(/^(?:author|sender|from|name|user|sender name)$/), t = col(/^(?:content|message|text|body|message body)$/)
  const media = col(/^(?:attachments?|media|files?)$/)
  if (d < 0 || s < 0 || t < 0) return null
  const raws: Raw[] = rows.slice(1).map(r => ({ at: when(r[d] ?? ""), sender: (r[s] ?? "").trim(), body: r[t] ?? "", system: false, media: media >= 0 && !!(r[media] ?? "").trim() }))
  return { id: f.name, label: f.name.replace(/\.csv$/i, ""), source: "CSV", raws: sorted(raws) }
}

/* ---------- Entry point ---------- */

/** Every conversation found in the given files (a zip may hold many). */
export function readConversations(files: InFile[], order?: DateOrder): Conversation[] {
  const out: Conversation[] = []
  // Meta splits long chats into message_1.json, message_2.json… in one folder: merge them.
  const meta = new Map<string, Json[]>()
  for (const f of files) {
    if (/(^|\/)message_\d+\.json$/i.test(f.name)) {
      try {
        const j = JSON.parse(f.text)
        if (isObj(j) && Array.isArray(j.participants)) { const dir = f.name.replace(/[^/]*$/, ""); meta.set(dir, [...(meta.get(dir) ?? []), j]); continue }
      } catch { /* fall through */ }
    }
    if (/\.json$/i.test(f.name)) out.push(...fromJson(f))
    else if (/\.xml$/i.test(f.name)) out.push(...fromSmsXml(f))
    else if (/\.csv$/i.test(f.name)) { const c = fromCsv(f); if (c) out.push(c) }
    else { const c = fromText(f, order); if (c) out.push(c) }
  }
  for (const [dir, parts] of meta) out.push(fromMeta(parts, dir, /instagram|your_instagram/i.test(dir) ? "Instagram" : "Messenger"))
  return out.filter(c => c.raws.some(r => r.sender && !r.system && !r.media && r.body.trim()))
}
