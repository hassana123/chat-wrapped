"use client"
// The year on one card: three layouts and five colours, saved or shared as a PNG.
import { useEffect, useMemo, useRef, useState } from "react"
import { Download, Share2 } from "lucide-react"
import type { Recap } from "@/lib/generic"
import { cardData, drawCard, LAYOUTS, PALETTES, type CardLayout } from "@/lib/card"

export default function SummaryCard({ r }: { r: Recap }) {
  const data = useMemo(() => cardData(r), [r])
  const ref = useRef<HTMLCanvasElement>(null)
  const [layout, setLayout] = useState<CardLayout>("grid")
  const [palette, setPalette] = useState(PALETTES.find(p => p.id === r.style) ?? PALETTES[0])
  const [note, setNote] = useState("")

  useEffect(() => {
    const draw = () => ref.current && drawCard(ref.current, data, layout, palette)
    draw()
    document.fonts?.ready.then(draw) // redraw once the display font has loaded
  }, [data, layout, palette])

  const file = () => new Promise<File | null>(res => ref.current?.toBlob(b => res(b && new File([b], `${data.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "our"}-wrapped.png`, { type: "image/png" })), "image/png") ?? res(null))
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
      <div className="relative w-full max-w-[340px]">
        <canvas ref={ref} role="img" aria-label={`Summary card: ${data.texts} texts, ${data.streak}-day streak, peak month ${data.peakMonth}, chat personality ${data.persona.name}.`} className="block h-auto w-full rounded-[22px] shadow-2xl" />
      </div>
      <div className="mt-3 flex gap-1.5" role="group" aria-label="Card layout">
        {LAYOUTS.map(l => <button key={l.id} type="button" aria-pressed={l.id === layout} onClick={() => setLayout(l.id)} className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${l.id === layout ? "bg-[var(--fg)] text-[var(--bg)]" : "border border-current/40"}`}>{l.label}</button>)}
      </div>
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
