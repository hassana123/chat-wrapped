"use client"
// Stats cards to save or share as PNGs: the year (three layouts), the people
// (a group's cast, or two people head to head) and the records; five colours each.
import { useEffect, useMemo, useRef, useState } from "react"
import { Download, Share2 } from "lucide-react"
import type { Recap } from "@/lib/generic"
import { cardData, drawCard, LAYOUTS, PALETTES, type CardKind, type CardLayout } from "@/lib/card"

export default function SummaryCard({ r }: { r: Recap }) {
  const data = useMemo(() => cardData(r), [r])
  const ref = useRef<HTMLCanvasElement>(null)
  const [layout, setLayout] = useState<CardLayout>("grid")
  const [kind, setKind] = useState<CardKind>("year")
  const group = r.names.length > 2
  const kinds: { id: CardKind; label: string }[] = [
    { id: "year", label: group ? "Our year" : "Our year" },
    ...(group ? (data.cast.length ? [{ id: "people" as const, label: "The cast" }] : []) : [{ id: "people" as const, label: "Head to head" }]),
    { id: "records", label: "Records" },
  ]
  const [palette, setPalette] = useState(PALETTES.find(p => p.id === r.style) ?? PALETTES[0])
  const [note, setNote] = useState("")

  useEffect(() => {
    const draw = () => ref.current && drawCard(ref.current, data, layout, palette, kind)
    draw()
    document.fonts?.ready.then(draw) // redraw once the display font has loaded
  }, [data, layout, palette, kind])

  const file = () => new Promise<File | null>(res => ref.current?.toBlob(b => res(b && new File([b], `${data.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "our"}-wrapped-${kind}.png`, { type: "image/png" })), "image/png") ?? res(null))
  const save = async () => {
    const f = await file()
    if (!f) return
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(f), download: f.name })
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    setNote("Saved to your downloads.")
  }
  const share = async () => {
    const f = await file()
    if (f && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f], title: `${data.title} Wrapped` }); return } catch { return }
    }
    await save()
    setNote("Sharing isn’t available here, so the image was saved instead.")
  }

  return (
    <div className="flex flex-col items-center" data-nodrag>
      <div className="mb-3 flex gap-1 rounded-full bg-[var(--fg)]/10 p-1" role="tablist" aria-label="Card">
        {kinds.map(k => <button key={k.id} type="button" role="tab" aria-selected={k.id === kind} onClick={() => setKind(k.id)} className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${k.id === kind ? "bg-[var(--fg)] text-[var(--bg)]" : ""}`}>{k.label}</button>)}
      </div>
      <div className="relative w-full max-w-[340px]">
        <canvas ref={ref} role="img" aria-label={kind === "year" ? `Summary card: ${data.texts} texts, ${data.streak}-day streak, peak month ${data.peakMonth}, chat personality ${data.persona.name}.` : kind === "records" ? `Records card: ${data.records.map(x => `${x.label} ${x.value}`).join(", ")}.` : data.cast.length ? `Cast card: ${data.cast.map(c => `${c.name}, ${c.role}`).join("; ")}.` : `Head to head card: ${data.versus.map(v => `${v.label} ${v.a} to ${v.b}`).join(", ")}.`} className="block h-auto w-full rounded-[22px] shadow-2xl" />
      </div>
      {kind === "year" && <div className="mt-3 flex gap-1.5" role="group" aria-label="Card layout">
        {LAYOUTS.map(l => <button key={l.id} type="button" aria-pressed={l.id === layout} onClick={() => setLayout(l.id)} className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${l.id === layout ? "bg-[var(--fg)] text-[var(--bg)]" : "border border-current/40"}`}>{l.label}</button>)}
      </div>}
      <div className="mt-3 flex gap-2" role="group" aria-label="Card colour">
        {PALETTES.map(p => <button key={p.id} type="button" aria-label={p.label} aria-pressed={p.id === palette.id} onClick={() => setPalette(p)} className={`size-7 rounded-full border-2 ${p.id === palette.id ? "border-[var(--fg)] scale-110" : "border-transparent"}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.tiles[0]} 50%)` }} />)}
      </div>
      <div className="mt-4 grid w-full max-w-[340px] grid-cols-2 gap-2.5">
        <button type="button" onClick={share} className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--fg)] px-4 py-3 text-sm font-extrabold text-[var(--bg)]"><Share2 size={16} /> Share</button>
        <button type="button" onClick={save} className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[var(--fg)] px-4 py-3 text-sm font-extrabold"><Download size={16} /> Save image</button>
      </div>
      {note && <p role="status" className="mt-2 text-xs opacity-75">{note}</p>}
    </div>
  )
}
