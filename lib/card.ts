// The summary card at the end of a Wrapped: the year on one shareable image.
// cardData() picks the numbers (all counted from the chat); drawCard() paints
// one of three layouts on a canvas, which is both what the slide shows and the
// image people save or share, so the two can never differ.
import type { Recap } from "./generic.ts"
import { persona, personas, type Persona } from "./persona.ts"
import { findCast } from "./cast.ts"

/** The kinds of card: the year, the people in it, and its records. */
export type CardKind = "year" | "people" | "records" | "personality"

export type CardLayout = "grid" | "poster" | "headline"
export const LAYOUTS: { id: CardLayout; label: string }[] = [{ id: "grid", label: "Tiles" }, { id: "poster", label: "Poster" }, { id: "headline", label: "Headline" }]

/** Card colours: background, text, and five tile colours. */
export type Palette = { id: string; label: string; bg: string; fg: string; dim: string; tiles: [string, string, string, string, string]; ink: string }
export const PALETTES: Palette[] = [
  { id: "plum", label: "Plum", bg: "#21152F", fg: "#F7F0E8", dim: "rgba(247,240,232,.55)", tiles: ["#FFD66B", "#FF5B65", "#B69CFF", "#58C9B4", "#F7F0E8"], ink: "#21152F" },
  { id: "coral", label: "Coral", bg: "#FF5B65", fg: "#21152F", dim: "rgba(33,21,47,.6)", tiles: ["#21152F", "#FFD66B", "#F7F0E8", "#B69CFF", "#58C9B4"], ink: "#21152F" },
  { id: "lilac", label: "Lilac", bg: "#B69CFF", fg: "#21152F", dim: "rgba(33,21,47,.6)", tiles: ["#F7F0E8", "#21152F", "#FFD66B", "#FF5B65", "#58C9B4"], ink: "#21152F" },
  { id: "mint", label: "Mint", bg: "#58C9B4", fg: "#21152F", dim: "rgba(33,21,47,.6)", tiles: ["#21152F", "#F7F0E8", "#FFD66B", "#FF5B65", "#B69CFF"], ink: "#21152F" },
  { id: "cream", label: "Cream", bg: "#F7F0E8", fg: "#21152F", dim: "rgba(33,21,47,.55)", tiles: ["#FF5B65", "#21152F", "#B69CFF", "#FFD66B", "#58C9B4"], ink: "#21152F" },
]

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

export type CardData = {
  title: string
  names: string
  year: string
  persona: Persona
  /** The chat's personalities, strongest first (the first is `persona`). */
  personalities: Persona[]
  texts: number
  /** Texts per month, oldest first, for the little bar chart. */
  months: number[]
  streak: number
  peakMonth: string
  peakDay: string
  emoji: string
  laughs: number
  /** Who sent what share (biggest first, at most 4). */
  people: { name: string; pct: number }[]
  /** Top topics and their share of conversations, if counted. */
  topics: { name: string; pct: number }[]
  daily: number[]
  /** A group's cast: a role each. */
  cast: { emoji: string; role: string; name: string; why: string }[]
  /** Two people side by side: a stat and each person's number. */
  versus: { label: string; a: number; b: number; unit?: string; lower?: boolean }[]
  pair: [string, string]
  /** The chat's records: a label, the big value, and a detail line. */
  records: { label: string; value: string; detail: string }[]
}

const LONG = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"))
const HOUR = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`

export function cardData(r: Recap): CardData {
  const s = r.stats, group = r.names.length > 2
  const [y1, y2] = [r.range[0].slice(0, 4), r.range[1].slice(0, 4)]
  const peak = s.months.reduce((b, m) => (m.n > b.n ? m : b), s.months[0] ?? { m: r.range[0].slice(0, 7), n: 0 })
  const total = s.per.reduce((a, b) => a + b, 0) || 1
  return {
    title: group ? r.group || r.title || "Our group" : `${r.names[0]} & ${r.names[1]}`,
    names: group ? `${r.names.length} people` : "",
    year: y1 === y2 ? y1 : `${y1}–${y2.slice(2)}`,
    persona: persona(r),
    personalities: personas(r, 3),
    texts: s.texts,
    months: s.months.map(m => m.n),
    streak: s.streak.days,
    peakMonth: MONTHS[Number(peak.m.slice(5, 7)) - 1] ?? "",
    peakDay: WEEKDAYS[s.weekdays.indexOf(Math.max(...s.weekdays))] ?? "",
    emoji: s.emojis[0]?.e ?? "",
    laughs: s.laughs.reduce((a, b) => a + b, 0),
    people: s.per.map((x, i) => ({ name: r.names[i], pct: Math.round((x / total) * 100) })).sort((a, b) => b.pct - a.pct).slice(0, 4),
    topics: (r.topics?.list ?? []).slice(0, 4).map(t => ({ name: t.label || t.name, pct: r.topics!.convos ? Math.max(1, Math.round((t.convos / r.topics!.convos) * 100)) : 0 })),
    daily: s.daily ?? [],
    cast: findCast(r).map(c => ({ emoji: c.emoji, role: c.role, name: r.names[c.who], why: c.why })),
    pair: [r.names[0], r.names[1] ?? ""],
    versus: group ? [] : [
      { label: "Texts", a: s.per[0], b: s.per[1] },
      { label: "Words", a: s.words[0], b: s.words[1] },
      { label: "Laughs", a: s.laughs[0], b: s.laughs[1] },
      { label: "Started the chat", a: s.starters[0], b: s.starters[1] },
      { label: "After midnight", a: s.night[0], b: s.night[1] },
      { label: "Emojis", a: s.emojiTotal[0], b: s.emojiTotal[1] },
      { label: "Questions", a: s.questions[0], b: s.questions[1] },
      ...(s.replyMins[0] && s.replyMins[1] ? [{ label: "Typical reply", a: s.replyMins[0], b: s.replyMins[1], unit: "min", lower: true }] : []),
    ].filter(v => v.a + v.b > 0).slice(0, 7),
    records: [
      { label: "Busiest day", value: fmt(s.busiest.count), detail: `texts on ${LONG(s.busiest.day)}` },
      { label: "Longest streak", value: `${fmt(s.streak.days)} days`, detail: `${LONG(s.streak.from)} – ${LONG(s.streak.to)}` },
      ...(r.crew?.duos[0] ? [{ label: "Best duo", value: `${r.names[r.crew.duos[0].a]} & ${r.names[r.crew.duos[0].b]}`, detail: `${fmt(r.crew.duos[0].n)} back-and-forths` }] : []),
      ...(r.crew?.threads[0] ? [{ label: "Biggest conversation", value: `${r.crew.threads[0].people} people`, detail: `${fmt(r.crew.threads[0].texts)} texts on ${LONG(r.crew.threads[0].day)}` }] : []),
      ...(r.crew?.comeback ? [{ label: "Longest disappearance", value: `${fmt(r.crew.comeback.days)} days`, detail: `${r.names[r.crew.comeback.who]}, back on ${LONG(r.crew.comeback.back)}` }] : []),
      ...(s.quietest ? [{ label: "Longest silence", value: `${fmt(s.quietest.days)} days`, detail: `from ${LONG(s.quietest.from)}` }] : []),
      { label: "Rush hour", value: HOUR(s.peakHour), detail: `${fmt(s.hours[s.peakHour])} texts in that hour, all year` },
      ...(s.emojis[0] ? [{ label: "Most-used emoji", value: s.emojis[0].e, detail: `${fmt(s.emojis[0].n)} times` }] : []),
    ].slice(0, 6),
  }
}

// ── drawing ────────────────────────────────────────────────────────────────
export const W = 1080, H = 1620
const PAD = 72

function fonts() {
  const v = (name: string, fb: string) => (typeof document !== "undefined" && getComputedStyle(document.documentElement).getPropertyValue(name).trim()) || fb
  return { sans: `${v("--nf-display", "")}, ui-sans-serif, system-ui, sans-serif`.replace(/^, /, ""), serif: `${v("--nf-serif", "")}, Georgia, serif`.replace(/^, /, "") }
}
const fmt = (n: number) => new Intl.NumberFormat("en-GB").format(n)

type Ctx = CanvasRenderingContext2D
function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 36, stroke?: string) {
  c.beginPath(); c.roundRect(x, y, w, h, r)
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 4; c.stroke() } else { c.fillStyle = fill; c.fill() }
}
/** Text that shrinks to fit `max` width. Returns the size used. */
function fit(c: Ctx, text: string, x: number, y: number, max: number, size: number, font: string, color: string, weight = 800, align: CanvasTextAlign = "left") {
  let s = size
  c.font = `${weight} ${s}px ${font}`
  while (c.measureText(text).width > max && s > 14) { s -= 2; c.font = `${weight} ${s}px ${font}` }
  c.fillStyle = color; c.textAlign = align; c.fillText(text, x, y); c.textAlign = "left"
  return s
}
const label = (c: Ctx, text: string, x: number, y: number, color: string, font: string) => { c.font = `700 24px ${font}`; c.fillStyle = color; c.fillText(text.toUpperCase().split("").join(String.fromCharCode(8202)), x, y) }

/** A grid of small squares, one per day, brighter on busier days (weeks as columns). */
function heat(c: Ctx, daily: number[], x: number, y: number, w: number, h: number, on: string, off: string) {
  if (!daily.length) return
  const weeks = Math.ceil(daily.length / 7)
  const cell = Math.min(w / weeks, h / 7), gap = Math.max(1.5, cell * 0.18)
  x += (w - weeks * cell) / 2 // centred
  const max = Math.max(1, ...[...daily].sort((a, b) => a - b).slice(Math.floor(daily.length * 0.95)))
  daily.forEach((n, i) => {
    const cx = x + Math.floor(i / 7) * cell, cy = y + (i % 7) * cell
    c.globalAlpha = n ? 0.3 + 0.7 * Math.min(1, n / max) : 1
    c.fillStyle = n ? on : off
    c.fillRect(cx, cy, cell - gap, cell - gap)
  })
  c.globalAlpha = 1
}
function bars(c: Ctx, values: number[], x: number, y: number, w: number, h: number, color: string) {
  if (!values.length) return
  const max = Math.max(1, ...values), bw = w / values.length
  values.forEach((v, i) => { const bh = Math.max(4, (v / max) * h); c.fillStyle = color; c.globalAlpha = v === max ? 1 : 0.45; c.fillRect(x + i * bw + bw * 0.15, y + h - bh, bw * 0.7, bh) })
  c.globalAlpha = 1
}

function header(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  label(c, `Wrapped · ${d.year}`, PAD, PAD + 24, p.dim, f.sans)
  fit(c, d.title, PAD, PAD + 112, W - PAD * 2, 84, f.sans, p.fg)
  const chip = `${d.persona.emoji} ${d.persona.name}`
  c.font = `800 30px ${f.sans}`
  const cw = c.measureText(chip).width + 48
  box(c, PAD, PAD + 140, cw, 60, p.tiles[0], 30)
  c.fillStyle = on(p.tiles[0], p); c.fillText(chip, PAD + 24, PAD + 181)
  if (d.names) { c.font = `600 28px ${f.sans}`; c.fillStyle = p.dim; c.fillText(d.names, PAD + cw + 24, PAD + 181) }
}
const footer = (c: Ctx, p: Palette, f: ReturnType<typeof fonts>) => label(c, "Made with Wrapped Studio", PAD, H - 48, p.dim, f.sans)
/** Text colour that reads on a tile. */
function on(tile: string, p: Palette) { return tile === "#21152F" ? "#F7F0E8" : p.ink }

function grid(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  header(c, d, p, f)
  const top = PAD + 240, gw = W - PAD * 2, g = 24
  // Row 1: texts (wide) + streak.
  const w1 = gw * 0.6, w2 = gw - w1 - g, h1 = 360
  box(c, PAD, top, w1, h1, p.tiles[0]); label(c, "Texts", PAD + 36, top + 56, on(p.tiles[0], p), f.sans)
  fit(c, fmt(d.texts), PAD + 36, top + 200, w1 - 72, 150, f.sans, on(p.tiles[0], p))
  bars(c, d.months, PAD + 36, top + 240, w1 - 72, 84, on(p.tiles[0], p))
  box(c, PAD + w1 + g, top, w2, h1, p.tiles[1]); label(c, "Streak", PAD + w1 + g + 36, top + 56, on(p.tiles[1], p), f.sans)
  fit(c, String(d.streak), PAD + w1 + g + 36, top + 200, w2 - 72, 150, f.sans, on(p.tiles[1], p))
  c.font = `700 32px ${f.sans}`; c.fillStyle = on(p.tiles[1], p); c.fillText("days in a row", PAD + w1 + g + 36, top + 260)
  // Row 2: peak month, best day, top emoji.
  const y2 = top + h1 + g, h2 = 230, w3 = (gw - g * 2) / 3
  ;[["Peak month", d.peakMonth, 2], ["Best day", d.peakDay.slice(0, 3), 3], ["Top emoji", d.emoji || "—", 4]].forEach(([t, v, i], k) => {
    const x = PAD + k * (w3 + g), tile = p.tiles[i as number]
    box(c, x, y2, w3, h2, tile); label(c, t as string, x + 28, y2 + 52, on(tile, p), f.sans)
    fit(c, v as string, x + 28, y2 + 175, w3 - 56, 84, f.sans, on(tile, p))
  })
  // Row 3: topics, or who talked most.
  const y3 = y2 + h2 + g + 40
  const rows = d.topics.length ? d.topics : d.people
  label(c, d.topics.length ? "Talked about" : "Who talked most", PAD, y3, p.dim, f.sans)
  fit(c, rows[0]?.name ?? "", W - PAD, y3, gw * 0.55, 40, f.sans, p.fg, 800, "right")
  const sum = rows.reduce((a, r) => a + r.pct, 0) || 1
  let x = PAD
  rows.forEach((r, i) => { const w = (r.pct / sum) * gw; box(c, x, y3 + 26, Math.max(8, w - 6), 30, p.tiles[i % 5], 15); x += w })
  c.font = `600 26px ${f.sans}`
  let lx = PAD
  rows.forEach((r, i) => { const t = `${r.name} ${r.pct}%`; const tw = c.measureText(t).width + 40; if (lx + tw > W - PAD) return; c.fillStyle = p.tiles[i % 5]; c.fillRect(lx, y3 + 86, 18, 18); c.fillStyle = p.fg; c.fillText(t, lx + 26, y3 + 104); lx += tw + 12 })
  // Row 4: laughs, then every day.
  const y4 = y3 + 150
  box(c, PAD, y4, gw, 92, p.fg, 46, p.fg)
  label(c, "Laughs shared", PAD + 36, y4 + 56, p.fg, f.sans)
  fit(c, `😂 ${fmt(d.laughs)}`, W - PAD - 36, y4 + 62, gw * 0.5, 40, f.sans, p.fg, 800, "right")
  heat(c, d.daily, PAD, y4 + 130, gw, H - (y4 + 130) - 110, p.tiles[0], p.fg === "#F7F0E8" ? "rgba(247,240,232,.08)" : "rgba(33,21,47,.08)")
  footer(c, p, f)
}

function poster(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  c.fillStyle = p.tiles[0]; c.fillRect(0, 0, W, H)
  const ink = on(p.tiles[0], p), dim = ink === "#F7F0E8" ? "rgba(247,240,232,.6)" : "rgba(33,21,47,.6)"
  const q = { ...p, fg: ink, dim, tiles: [p.bg, ...p.tiles.slice(1)] as Palette["tiles"] }
  header(c, d, q, f)
  heat(c, d.daily, PAD, PAD + 250, W - PAD * 2, 150, ink, ink === "#F7F0E8" ? "rgba(247,240,232,.12)" : "rgba(33,21,47,.1)")
  const top = PAD + 470, col = (W - PAD * 2) / 2
  const rows = d.topics.length ? d.topics : d.people
  label(c, d.topics.length ? "Top topics" : "Loudest", PAD, top, dim, f.sans)
  rows.slice(0, 4).forEach((r, i) => { c.font = `600 28px ${f.sans}`; c.fillStyle = dim; c.fillText(String(i + 1), PAD, top + 66 + i * 62); fit(c, r.name, PAD + 40, top + 66 + i * 62, col - 70, 40, f.sans, ink) })
  label(c, "Peak moments", PAD + col, top, dim, f.sans)
  fit(c, d.peakMonth, PAD + col, top + 66, col, 42, f.sans, ink); c.font = `500 28px ${f.sans}`; c.fillStyle = dim; c.fillText("Busiest month", PAD + col, top + 104)
  fit(c, `${d.peakDay}s`, PAD + col, top + 182, col, 42, f.sans, ink); c.font = `500 28px ${f.sans}`; c.fillStyle = dim; c.fillText("Busiest day", PAD + col, top + 220)
  const big: [string, string][] = [["Texts", fmt(d.texts)], ["Day streak", String(d.streak)], ["Laughs", fmt(d.laughs)]]
  big.forEach(([t, v], i) => {
    const y = top + 340 + i * 190
    c.fillStyle = ink; c.fillRect(PAD, y, W - PAD * 2, 4)
    label(c, t, PAD, y + 120, ink, f.sans)
    fit(c, v, W - PAD, y + 150, W * 0.55, 140, f.sans, ink, 800, "right")
  })
  footer(c, q, f)
}

function headline(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  label(c, `${d.title} · ${d.year}`, PAD, PAD + 24, p.dim, f.sans)
  c.font = `800 56px ${f.sans}`; c.fillStyle = p.fg; c.fillText(d.names ? "This year the group sent" : "This year we sent", PAD, PAD + 130)
  fit(c, fmt(d.texts), PAD, PAD + 380, W - PAD * 2, 300, f.sans, p.tiles[0])
  c.font = `800 56px ${f.sans}`; c.fillStyle = p.fg; c.fillText("texts.", PAD, PAD + 470)
  c.font = `500 34px ${f.serif}`; c.fillStyle = p.dim; c.fillText(d.persona.why, PAD, PAD + 530, W - PAD * 2)
  const top = PAD + 590, g = 24, w = (W - PAD * 2 - g) / 2, h = 160
  const tiles: [string, string][] = [["Streak", `${d.streak} days`], ["Personality", d.persona.name], ["Peak month", d.peakMonth], ["Best day", d.peakDay], [d.topics.length ? "Top topic" : "Top emoji", d.topics[0]?.name ?? (d.emoji || "—")], ["Laughs", fmt(d.laughs)]]
  tiles.forEach(([t, v], i) => {
    const x = PAD + (i % 2) * (w + g), y = top + Math.floor(i / 2) * (h + g)
    const filled = i === 0 || i === 3
    box(c, x, y, w, h, p.tiles[0], 32, filled ? undefined : p.tiles[0])
    const ink = filled ? on(p.tiles[0], p) : p.fg
    label(c, t, x + 28, y + 50, filled ? ink : p.dim, f.sans)
    fit(c, v, x + 28, y + 122, w - 56, 52, f.sans, ink)
  })
  const yh = top + 3 * (h + g) + 30
  label(c, "Every day", PAD, yh, p.dim, f.sans)
  heat(c, d.daily, PAD, yh + 24, W - PAD * 2, H - yh - 130, p.tiles[0], p.fg === "#F7F0E8" ? "rgba(247,240,232,.08)" : "rgba(33,21,47,.08)")
  footer(c, p, f)
}

/** The people card: a group's cast, or two people head to head. */
function peopleCard(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  label(c, `${d.title} · ${d.year}`, PAD, PAD + 24, p.dim, f.sans)
  if (d.cast.length) {
    c.font = `800 76px ${f.sans}`; c.fillStyle = p.fg; c.fillText("Meet the cast", PAD, PAD + 120)
    const rows = d.cast.slice(0, 8), top = PAD + 170, rh = Math.min(158, (H - top - 120) / rows.length)
    rows.forEach((m, i) => {
      const y = top + i * rh, tile = p.tiles[i % 5]
      box(c, PAD, y, W - PAD * 2, rh - 16, tile, 28)
      const ink = on(tile, p)
      c.font = `${Math.round(rh * 0.42)}px ${f.sans}`; c.fillStyle = ink; c.fillText(m.emoji, PAD + 24, y + rh * 0.58)
      label(c, m.role, PAD + 24 + rh * 0.6, y + rh * 0.3, ink, f.sans)
      fit(c, m.name, PAD + 24 + rh * 0.6, y + rh * 0.62, W - PAD * 2 - rh * 0.6 - 48, Math.round(rh * 0.3), f.sans, ink)
      c.font = `500 ${Math.round(rh * 0.16)}px ${f.sans}`; c.fillStyle = ink; c.globalAlpha = 0.8; c.fillText(m.why, PAD + 24 + rh * 0.6, y + rh * 0.82, W - PAD * 2 - rh * 0.6 - 48); c.globalAlpha = 1
    })
  } else {
    c.font = `800 76px ${f.sans}`; c.fillStyle = p.fg; c.fillText("Head to head", PAD, PAD + 120)
    const [A, B] = d.pair
    fit(c, A, PAD, PAD + 200, (W - PAD * 2) / 2 - 20, 44, f.sans, p.tiles[0])
    fit(c, B, W - PAD, PAD + 200, (W - PAD * 2) / 2 - 20, 44, f.sans, p.tiles[1], 800, "right")
    const top = PAD + 250, rh = Math.min(150, (H - top - 120) / d.versus.length), gw = W - PAD * 2
    d.versus.forEach((v, i) => {
      const y = top + i * rh, tot = v.a + v.b || 1
      // A shorter reply time wins the bigger share; each side keeps room for its number.
      const aw = Math.min(0.85, Math.max(0.15, v.lower ? v.b / tot : v.a / tot))
      fit(c, v.label.toUpperCase(), W / 2, y + 34, gw, 24, f.sans, p.dim, 700, "center")
      box(c, PAD, y + 52, gw, 44, p.fg === "#F7F0E8" ? "rgba(247,240,232,.1)" : "rgba(33,21,47,.1)", 22)
      box(c, PAD, y + 52, gw * aw, 44, p.tiles[0], 22)
      box(c, PAD + gw * aw, y + 52, gw * (1 - aw), 44, p.tiles[1], 22)
      const fa = `${fmt(v.a)}${v.unit ? ` ${v.unit}` : ""}`, fb = `${fmt(v.b)}${v.unit ? ` ${v.unit}` : ""}`
      fit(c, fa, PAD + 22, y + 84, gw / 2 - 40, 26, f.sans, on(p.tiles[0], p))
      fit(c, fb, W - PAD - 22, y + 84, gw / 2 - 40, 26, f.sans, on(p.tiles[1], p), 800, "right")
    })
  }
  footer(c, p, f)
}

/** The records card: the chat's personal bests. */
function recordsCard(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  label(c, `${d.title} · ${d.year}`, PAD, PAD + 24, p.dim, f.sans)
  c.font = `800 76px ${f.sans}`; c.fillStyle = p.fg; c.fillText("The records", PAD, PAD + 120)
  const rows = d.records, top = PAD + 180, rh = (H - top - 110) / rows.length
  rows.forEach((x, i) => {
    const y = top + i * rh
    c.fillStyle = p.tiles[i % 5]; c.beginPath(); c.roundRect(PAD, y + 18, 12, rh - 36, 6); c.fill()
    label(c, x.label, PAD + 40, y + 46, p.dim, f.sans)
    fit(c, x.value, PAD + 40, y + 46 + rh * 0.42, W - PAD * 2 - 40, Math.round(rh * 0.4), f.sans, p.fg)
    c.font = `500 28px ${f.sans}`; c.fillStyle = p.dim; c.fillText(x.detail, PAD + 40, y + 46 + rh * 0.42 + 44, W - PAD * 2 - 40)
  })
  footer(c, p, f)
}

/** Wraps text onto at most `lines` lines (the last one ends with … if cut). Returns the next y. */
function wrap(c: Ctx, text: string, x: number, y: number, max: number, lh: number, lines: number, align: CanvasTextAlign = "left") {
  const words = text.split(/\s+/); const out: string[] = []; let cur = ""
  for (const w of words) {
    const t = cur ? cur + " " + w : w
    if (c.measureText(t).width > max && cur) { out.push(cur); cur = w } else cur = t
  }
  if (cur) out.push(cur)
  const shown = out.slice(0, lines)
  if (out.length > lines) shown[lines - 1] = shown[lines - 1].replace(/[\s.,;:!?]*$/, "") + "…"
  c.textAlign = align
  shown.forEach((l, i) => c.fillText(l, x, y + i * lh))
  c.textAlign = "left"
  return y + shown.length * lh
}

/** Readable text on a tile colour: light on dark tiles, the palette's ink on light ones. */
const textOn = (hex: string, p: Palette) => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 < 0.4 ? "#F7F0E8" : p.ink
}

/** The personality card: what kind of chat this is, and what else stands out. */
function personalityCard(c: Ctx, d: CardData, p: Palette, f: ReturnType<typeof fonts>) {
  label(c, `${d.title} · ${d.year}`, PAD, PAD + 24, p.dim, f.sans)
  const [main, ...rest] = d.personalities
  const shownRest = rest.slice(0, 2)
  // With fewer extras the main block grows, so the card never has a big empty patch.
  const hx = PAD, hy = PAD + 70, hw = W - PAD * 2, hh = 760 + (2 - shownRest.length) * 100
  const dy = (hh - 760) / 2, hink = textOn(p.tiles[0], p)
  box(c, hx, hy, hw, hh, p.tiles[0], 56)
  c.textAlign = "center"
  c.font = `700 24px ${f.sans}`; c.fillStyle = hink; c.globalAlpha = 0.65
  c.fillText("OUR CHAT PERSONALITY", W / 2, hy + 80 + dy); c.globalAlpha = 1
  c.font = `260px ${f.sans}`; c.fillStyle = hink; c.fillText(main.emoji, W / 2, hy + 400 + dy)
  c.textAlign = "left"
  fit(c, main.name, W / 2, hy + 540 + dy, hw - 80, 110, f.sans, hink, 800, "center")
  c.font = `500 36px ${f.serif}`; c.fillStyle = hink; c.globalAlpha = 0.85
  wrap(c, main.why, W / 2, hy + 620 + dy, hw - 120, 48, 3, "center"); c.globalAlpha = 1
  const top = hy + hh + 56
  label(c, rest.length ? "ALSO A BIT" : "A STEADY, EVEN CHAT", PAD, top + 10, p.dim, f.sans)
  shownRest.forEach((x, i) => {
    const y = top + 40 + i * 168, ink = textOn(p.tiles[i + 1], p)
    box(c, PAD, y, hw, 144, p.tiles[i + 1], 36)
    c.font = `64px ${f.sans}`; c.fillStyle = ink; c.fillText(x.emoji, PAD + 34, y + 94)
    fit(c, x.name, PAD + 140, y + 62, hw - 180, 44, f.sans, ink)
    c.font = `500 26px ${f.sans}`; c.fillStyle = ink; c.globalAlpha = 0.8
    wrap(c, x.why, PAD + 140, y + 104, hw - 180, 32, 1); c.globalAlpha = 1
  })
  footer(c, p, f)
}

export function drawCard(canvas: HTMLCanvasElement, d: CardData, layout: CardLayout, p: Palette, kind: CardKind = "year") {
  canvas.width = W; canvas.height = H
  const c = canvas.getContext("2d")!
  const f = fonts()
  c.clearRect(0, 0, W, H)
  c.save(); c.beginPath(); c.roundRect(0, 0, W, H, 56); c.clip()
  c.fillStyle = p.bg; c.fillRect(0, 0, W, H)
  if (kind === "people") peopleCard(c, d, p, f)
  else if (kind === "records") recordsCard(c, d, p, f)
  else if (kind === "personality") personalityCard(c, d, p, f)
  else ({ grid, poster, headline })[layout](c, d, p, f)
  c.restore()
}
