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
    { id: "personality", label: "Personality" },
    { id: "records", label: "Records" },
  ]
  const [palette, setPalette] = useState(PALETTES.find(p => p.id === r.style) ?? PALETTES[0])
  const [note, setNote] = useState("")
  const saveLink = useRef<HTMLAnchorElement>(null)
  const settings = useMemo(() => ({ data, layout, palette, kind }), [data, layout, palette, kind])
  const [image, setImage] = useState<{ settings: typeof settings; blob: Blob; url: string; name: string } | null>(null)
  const ready = image?.settings === settings ? image : null

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const { data, layout, palette, kind } = settings
    let active = true, url: string | undefined
    setNote("")
    const failed = () => { if (active) setNote("Couldn’t prepare this image. Try another card or colour.") }
    const prepare = async () => {
      drawCard(canvas, data, layout, palette, kind)
      if (document.fonts?.status === "loading") {
        await document.fonts.ready
        if (!active) return
        drawCard(canvas, data, layout, palette, kind)
      }
      canvas.toBlob(blob => {
        if (!active) return
        if (!blob) { failed(); return }
        url = URL.createObjectURL(blob)
        const title = data.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "our"
        setImage({ settings, blob, url, name: `${title}-wrapped-${kind}.png` })
      }, "image/png")
    }
    void prepare().catch(failed)
    return () => { active = false; if (url) URL.revokeObjectURL(url) }
  }, [settings])

  const share = async () => {
    if (!ready) return
    setNote("")
    try {
      if (typeof navigator.share === "function" && typeof File === "function") {
        const files = [new File([ready.blob], ready.name, { type: "image/png" })]
        if (navigator.canShare?.({ files })) {
          await navigator.share({ files, title: `${data.title} Wrapped` })
          return
        }
      }
      saveLink.current?.click()
      setNote("Image download started. You can share the PNG from your downloads.")
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setNote("Couldn’t open sharing. Use Save image to download the PNG.")
      }
    }
  }

  return (
    <div className="flex flex-col items-center" data-nodrag>
      <div className="mb-3 flex gap-1 rounded-full bg-[var(--fg)]/10 p-1" role="tablist" aria-label="Card">
        {kinds.map(k => <button key={k.id} type="button" role="tab" aria-selected={k.id === kind} onClick={() => setKind(k.id)} className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${k.id === kind ? "bg-[var(--fg)] text-[var(--bg)]" : ""}`}>{k.label}</button>)}
      </div>
      <div className="relative w-full max-w-[340px]">
        <canvas ref={ref} role="img" aria-label={kind === "year" ? `Summary card: ${data.texts} texts, ${data.streak}-day streak, peak month ${data.peakMonth}, chat personality ${data.persona.name}.` : kind === "personality" ? `Personality card: ${data.personalities.map(x => x.name).join(", ")}.` : kind === "records" ? `Records card: ${data.records.map(x => `${x.label} ${x.value}`).join(", ")}.` : data.cast.length ? `Cast card: ${data.cast.map(c => `${c.name}, ${c.role}`).join("; ")}.` : `Head to head card: ${data.versus.map(v => `${v.label} ${v.a} to ${v.b}`).join(", ")}.`} className="block h-auto w-full rounded-[22px] shadow-2xl" />
      </div>
      {kind === "year" && <div className="mt-3 flex gap-1.5" role="group" aria-label="Card layout">
        {LAYOUTS.map(l => <button key={l.id} type="button" aria-pressed={l.id === layout} onClick={() => setLayout(l.id)} className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${l.id === layout ? "bg-[var(--fg)] text-[var(--bg)]" : "border border-current/40"}`}>{l.label}</button>)}
      </div>}
      <div className="mt-3 flex gap-2" role="group" aria-label="Card colour">
        {PALETTES.map(p => <button key={p.id} type="button" aria-label={p.label} aria-pressed={p.id === palette.id} onClick={() => setPalette(p)} className={`size-7 rounded-full border-2 ${p.id === palette.id ? "border-[var(--fg)] scale-110" : "border-transparent"}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.tiles[0]} 50%)` }} />)}
      </div>
      <div className="mt-4 grid w-full max-w-[340px] grid-cols-2 gap-2.5">
        <button type="button" onClick={share} disabled={!ready} className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--fg)] px-4 py-3 text-sm font-extrabold text-[var(--bg)] disabled:opacity-50"><Share2 size={16} /> Share</button>
        {ready ? (
          <a ref={saveLink} href={ready.url} download={ready.name} className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[var(--fg)] px-4 py-3 text-sm font-extrabold"><Download size={16} /> Save image</a>
        ) : (
          <button type="button" disabled className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[var(--fg)] px-4 py-3 text-sm font-extrabold opacity-50"><Download size={16} /> Save image</button>
        )}
      </div>
      {note && <p role="status" className="mt-2 text-xs opacity-75">{note}</p>}
    </div>
  )
}
