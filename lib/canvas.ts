// Draws the PNG memory cards and the PDF pages on <canvas>, from the same
// Stats object the recap uses. Canvas keeps emojis and curly quotes intact.
import type { Exchange, Stats } from "./analyze.ts"
import { CLOSING, fmt, hourLabel, longDate, monthName, type Memory } from "./story.ts"
import { timelineItems } from "./timeline.ts"

const C = { plum: "#21152F", coral: "#FF5B65", lilac: "#B69CFF", gold: "#FFD66B", cream: "#F7F0E8", mint: "#58C9B4" }
const family = (v: string, fallback: string) =>
  (typeof document !== "undefined" && getComputedStyle(document.documentElement).getPropertyValue(v).trim()) || fallback
const fonts = () => ({ sans: family("--nf-display", "system-ui, sans-serif"), serif: family("--nf-serif", "Georgia, serif") })

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = []
  for (const para of text.split("\n")) {
    let line = ""
    for (const word of para.split(/(\s+)/)) {
      const next = line + word
      if (ctx.measureText(next.trimEnd()).width > width && line.trim()) { out.push(line.trimEnd()); line = word.trimStart() }
      else line = next
    }
    out.push(line.trimEnd())
  }
  return out
}

type TextOpts = { size: number; weight?: number; serif?: boolean; italic?: boolean; color?: string; lh?: number; width?: number; mark?: string }

/** A page with a y cursor. `text` wraps and returns false when it doesn't fit, so callers can start a new page. */
class Page {
  ctx: CanvasRenderingContext2D
  y: number
  constructor(public canvas: HTMLCanvasElement, public pad: number, bg: string, public ink: string) {
    this.ctx = canvas.getContext("2d")!
    this.ctx.fillStyle = bg
    this.ctx.fillRect(0, 0, canvas.width, canvas.height)
    this.y = pad
  }
  get width() { return this.canvas.width - this.pad * 2 }
  font(o: TextOpts) {
    const f = fonts()
    this.ctx.font = `${o.italic ? "italic " : ""}${o.weight ?? 400} ${o.size}px ${o.serif ? f.serif : f.sans}`
  }
  measure(text: string, o: TextOpts) { this.font(o); return wrap(this.ctx, text, o.width ?? this.width).length * o.size * (o.lh ?? 1.35) }
  fits(h: number) { return this.y + h <= this.canvas.height - this.pad }
  text(text: string, o: TextOpts, x = this.pad) {
    this.font(o)
    const lines = wrap(this.ctx, text, o.width ?? this.width)
    const lh = o.size * (o.lh ?? 1.35)
    for (const line of lines) {
      if (o.mark) {
        this.ctx.fillStyle = o.mark
        this.ctx.fillRect(x - 4, this.y + lh * 0.45, this.ctx.measureText(line).width + 8, lh * 0.42)
      }
      this.ctx.fillStyle = o.color ?? this.ink
      this.ctx.textBaseline = "top"
      this.ctx.fillText(line, x, this.y + (lh - o.size) / 2)
      this.y += lh
    }
    return lines.length * lh
  }
  gap(h: number) { this.y += h }
}

const canvas = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h })

/* ---------- PNG memory cards (1080 × 1350) ---------- */

export type CardKind = "streak" | "comedian" | "yes"
export const CARDS: { kind: CardKind; label: string }[] = [
  { kind: "streak", label: "The streak" },
  { kind: "comedian", label: "The award" },
  { kind: "yes", label: "The night it began" },
]

export function drawCard(kind: CardKind, s: Stats): HTMLCanvasElement {
  const cv = canvas(1080, 1350)
  const theme = kind === "streak" ? [C.mint, C.plum] : kind === "comedian" ? [C.coral, C.plum] : [C.plum, C.cream]
  const p = new Page(cv, 96, theme[0], theme[1])
  const footer = () => {
    p.y = cv.height - 96 - 40
    p.text("HASSANA × ASSAD · DATING WRAPPED", { size: 26, weight: 800 })
  }
  if (kind === "streak") {
    p.text("LONGEST STREAK", { size: 30, weight: 800 }); p.gap(60)
    p.text(`${s.relationship.streak.length}/${s.relationship.calendarDays}`, { size: 230, weight: 800, lh: 1.05 }); p.gap(30)
    p.text("days as a couple. Not a single one without a text.", { size: 62, weight: 800, lh: 1.15 }); p.gap(40)
    p.text(`${fmt(s.relationship.texts)} texts between ${longDate(s.relationship.from)} and ${longDate(s.relationship.to)}.`, { size: 38, serif: true, italic: true })
  } else if (kind === "comedian") {
    p.text("HASSANA’S PERSONAL PICK", { size: 30, weight: 800 }); p.gap(80)
    const ctx = p.ctx
    ctx.save(); ctx.translate(540, p.y + 200); ctx.rotate(-0.05)
    ctx.strokeStyle = C.plum; ctx.lineWidth = 10; ctx.strokeRect(-430, -190, 860, 380)
    ctx.lineWidth = 3; ctx.strokeRect(-412, -172, 824, 344)
    ctx.restore()
    const top = p.y
    p.y = top + 70
    p.text("THE CERTIFIED", { size: 84, weight: 800, lh: 1.05 }, 160)
    p.text("UNFUNNY", { size: 84, weight: 800, lh: 1.05 }, 160)
    p.text("COMEDIAN", { size: 84, weight: 800, lh: 1.05 }, 160)
    p.y = top + 450
    p.text("Awarded to Assad", { size: 52, weight: 800 }); p.gap(30)
    p.text(`Told he wasn’t funny ${fmt(s.notFunny.Hassana)} times. Sent ${fmt(s.laughs.Assad)} 😂 anyway.`, { size: 40, serif: true, italic: true, lh: 1.35 })
  } else {
    const ex = s.exchanges.girlfriend
    p.text("10 SEPTEMBER 2025", { size: 30, weight: 800, color: C.gold }); p.gap(60)
    for (const l of ex?.lines.slice(0, 2) ?? []) {
      p.text(l.sender.toUpperCase(), { size: 26, weight: 800, color: C.lilac }); p.gap(8)
      p.text(l.text, { size: l.key ? 74 : 58, weight: 800, lh: 1.15, mark: l.key ? "rgba(255,91,101,.55)" : undefined }); p.gap(48)
    }
  }
  footer()
  return cv
}

/* ---------- PDF report (A4 at 150 dpi) ---------- */

export async function buildReport(s: Stats, memories: Memory[], letter: string) {
  const { jsPDF } = await import("jspdf")
  const W = 1240, H = 1754, PAD = 110
  const pages: HTMLCanvasElement[] = []
  let p: Page
  const next = (bg = C.cream, ink = C.plum) => { const cv = canvas(W, H); pages.push(cv); p = new Page(cv, PAD, bg, ink); return p }
  const ensure = (h: number) => { if (!p.fits(h)) next() }
  const h1 = (t: string) => { ensure(200); p.gap(20); p.text(t, { size: 64, weight: 800, lh: 1.1 }); p.gap(24) }
  const row = (label: string, value: string) => {
    ensure(60)
    const y = p.y
    p.text(label, { size: 30, width: p.width - 380 })
    const after = p.y
    p.y = y
    p.font({ size: 30, weight: 800 })
    p.ctx.fillStyle = p.ink
    p.ctx.textAlign = "right"; p.ctx.fillText(value, W - PAD, y + 5); p.ctx.textAlign = "left"
    p.y = Math.max(after, y + 40) + 14
  }
  const para = (t: string, o: Partial<TextOpts> = {}) => { const opts = { size: 30, serif: true, ...o }; ensure(p.measure(t, opts)); p.text(t, opts); p.gap(16) }
  const r = s.relationship, pre = s.prequel

  next(C.plum, C.cream)
  p!.gap(240)
  p!.text("DATING WRAPPED", { size: 34, weight: 800, color: C.coral }); p!.gap(20)
  p!.text("Hassana × Assad", { size: 120, weight: 800, lh: 1.05 }); p!.gap(20)
  p!.text(`${longDate(r.from)} – ${longDate(r.to)}`, { size: 40, serif: true, italic: true }); p!.gap(140)
  for (const [n, l] of [[fmt(r.texts), "texts as a couple"], [`${r.streak.length}/${r.calendarDays}`, "days with at least one text"], [fmt(pre.texts), "texts in the talking stage"]]) {
    p!.text(n, { size: 96, weight: 800, color: C.gold, lh: 1.05 }); p!.text(l, { size: 34 }); p!.gap(40)
  }
  p!.y = H - PAD - 60
  p!.text(`Counted from ${s.source.file} on this device · rules ${s.rulesVersion}`, { size: 22, color: C.lilac })

  next()
  h1("The talking stage")
  row("Dates", `${longDate(pre.from)} – ${longDate(pre.to)}`)
  row("Texts", fmt(pre.texts))
  row("Texts per day", fmt(pre.perDay))
  for (const m of pre.months) row(`  ${monthName(m.month)}${m.days < 28 ? ` (${m.days} days)` : ""}`, `${fmt(m.count)} · ${Math.round(m.count / m.days)}/day`)
  row(`The last ${pre.lastStretch.days} days before “yes”`, `${fmt(Math.round(pre.lastStretch.texts / pre.lastStretch.days))}/day`)
  row("Busiest day ever", `${longDate(s.busiestEver.day)} · ${fmt(s.busiestEver.count)}`)
  h1("By the numbers")
  row("Texts as a couple", fmt(r.texts))
  row("Texts sent · Hassana / Assad", `${fmt(r.byPerson.Hassana)} / ${fmt(r.byPerson.Assad)}`)
  row("Words written · Hassana / Assad", `${fmt(r.words.Hassana)} / ${fmt(r.words.Assad)}`)
  row("Days with at least one text", `${r.activeDays}/${r.calendarDays}`)
  row("Longest streak (whole archive)", `${s.archive.streak.length} days`)
  row("Favourite hour", `${hourLabel(r.peakHour.hour)} · ${fmt(r.peakHour.count)}`)
  row("Busiest day as a couple", `${longDate(r.busiestDay.day)} · ${fmt(r.busiestDay.count)}`)
  row("Midnight–4 AM · Hassana / Assad", `${fmt(r.night.Hassana)} / ${fmt(r.night.Assad)}`)
  row("5–7 AM · Hassana / Assad", `${fmt(r.early.Hassana)} / ${fmt(r.early.Assad)}`)
  row("Restarted the chat after 6+ quiet hours", `${fmt(r.starters.Hassana)} / ${fmt(r.starters.Assad)}`)
  row("Double texts (30+ min, no reply)", `${fmt(r.doubleTexts.Hassana)} / ${fmt(r.doubleTexts.Assad)}`)
  row("Texts with a question mark", `${fmt(r.questions.Hassana)} / ${fmt(r.questions.Assad)}`)

  h1("How we talk")
  for (const e of s.emojis.slice(0, 5)) row(`${e.emoji}  (Hassana ${fmt(e.Hassana)} · Assad ${fmt(e.Assad)})`, fmt(e.count))
  row("“rich kid” · Hassana / Assad", `${fmt(s.nicknames.richKid.Hassana)} / ${fmt(s.nicknames.richKid.Assad)}`)
  row("The Old Joke (Hassana calling Assad old)", fmt(s.nicknames.old.Hassana))
  for (const w of s.signatures) row(`“${w.label}” · ${w.owner}`, `${fmt(w.count)} vs ${fmt(w.other)}`)
  row("“Love you” before / after the disclaimer", `${fmt(s.loveYou.before)} / ${fmt(s.loveYou.after)}`)

  h1("Who does what · Hassana / Assad")
  const hb = s.habits, two = (v: { Hassana: number; Assad: number }) => `${fmt(v.Hassana)} / ${fmt(v.Assad)}`
  row("Texts with “sorry”", two(hb.sorry.all))
  row("…of which sympathy (“eyya sorry”, “sorry about that”)", two(hb.sorry.sympathy))
  row("Clear apologies (“my bad”, “I am sorry”)", two(hb.sorry.apology))
  row("Check-ins (eaten? home? your day? what are you doing?)", two(hb.checkIns))
  row("First text of the day", two(hb.firstOfDay))
  row("Last text of the night", two(hb.lastOfDay))
  row("“Good morning” / “Good night”", `${two(hb.goodMorning)} · ${two(hb.goodNight)}`)
  row("Typical reply time (seconds)", `${Math.round(hb.replyMedian.Hassana / 1000)} / ${Math.round(hb.replyMedian.Assad / 1000)}`)
  row("“Thank you”", two(hb.thanks))
  row("“I miss you”", two(hb.missYou))
  row("“I told you”", two(hb.toldYou))
  if (hb.longest) row("Longest single text", `${fmt(hb.longest.words)} words · ${hb.longest.sender}, ${longDate(hb.longest.day)}`)

  h1("The awards")
  for (const [name, who, why] of [
    ["The Double-Text Champion", "Hassana", `${fmt(r.doubleTexts.Hassana)} double texts to ${fmt(r.doubleTexts.Assad)}`],
    ["Chief Question Officer", "Assad", `${fmt(r.questions.Assad)} question texts to ${fmt(r.questions.Hassana)}`],
    ["Head of the Tomato Department 🍅", "Assad", `${fmt(s.tomatoes.Assad)} tomatoes to ${fmt(s.tomatoes.Hassana)}`],
    ["The Certified Unfunny Comedian", "Assad", `Hassana’s pick. “Not funny” ×${fmt(s.notFunny.Hassana)}; 😂 ×${fmt(s.laughs.Assad)} anyway`],
  ]) { ensure(150); p!.text(name, { size: 38, weight: 800 }); p!.text(`${who} · ${why}`, { size: 28, serif: true, italic: true }); p!.gap(24) }

  next()
  h1("The highlights")
  const order = ["origin", "yes", "status", "girlfriend", "patient-dog", "breathe", "monthiversary", "birthday", "court", "unfunny", "seven-years", "rich-kid", "disclaimer", "one-year", "today"]
  for (const id of order) {
    const ex: Exchange | undefined = s.exchanges[id]
    if (!ex) continue
    ensure(220)
    p!.text(`${ex.title} · ${longDate(ex.date)}`, { size: 34, weight: 800 }); p!.gap(12)
    for (const l of ex.lines) {
      const body = l.text
      const head = `${l.skipped ? `(${l.skipped} texts later) ` : ""}${l.sender}:`
      ensure(p!.measure(body, { size: 27, width: p!.width - 40 }) + 40)
      p!.text(head, { size: 22, weight: 800, color: l.sender === "Hassana" ? C.coral : "#6b4fd8" })
      p!.text(body, { size: 27, lh: 1.4, width: p!.width - 40, mark: l.key ? "rgba(255,214,107,.9)" : undefined }, PAD + 20)
      p!.gap(8)
    }
    p!.gap(30)
  }

  h1("The timeline")
  for (const it of timelineItems(s, memories)) {
    ensure(120)
    p!.text(`${longDate(it.date)} · ${it.src === "Memory" ? "Saved memory" : "From the chat"}`, { size: 22, weight: 800, color: C.coral })
    p!.text(it.title, { size: 30, weight: 800 })
    if (it.detail) para(it.detail, { size: 24, italic: true })
    p!.gap(10)
  }

  next()
  h1("A letter")
  for (const t of letter.split(/\n\s*\n/)) para(t.trim(), { size: 32, lh: 1.55 })
  p!.gap(60)
  para(CLOSING, { size: 44, weight: 700, italic: true, lh: 1.3 })
  h1("How we counted")
  para(`Source: ${s.source.file}, ${fmt(s.source.records)} records from ${longDate(s.source.firstDay)} to ${longDate(s.source.lastDay)}. Excluded before counting: ${fmt(s.source.excluded.media)} media records (with any caption), ${fmt(s.source.excluded.attachment)} album headers, ${fmt(s.source.excluded.call)} calls, ${fmt(s.source.excluded.deleted)} deleted messages and ${fmt(s.source.excluded.system)} WhatsApp notices. ${fmt(s.source.texts)} texts remain. Talking stage: ${longDate(pre.from)} – ${longDate(pre.to)}. Relationship: ${longDate(r.from)} – ${longDate(r.to)}, inclusive. Times are as printed in the export.`, { size: 24 })

  const doc = new jsPDF({ unit: "px", format: [W, H], hotfixes: ["px_scaling"] })
  pages.forEach((cv, i) => {
    if (i) doc.addPage([W, H])
    doc.addImage(cv.toDataURL("image/jpeg", 0.86), "JPEG", 0, 0, W, H)
  })
  return doc.output("blob")
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement("a"), { href: url, download: name })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
