"use client"
// Two previews of what a Wrapped looks like, with made-up numbers: a phone that plays
// a few slides, and the cards people save or share (drawn by the same code the app uses).
import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Pause, Play } from "lucide-react"
import { drawCard, PALETTES, type CardKind } from "@/lib/card"
import { SAMPLE } from "./sample"

const SLIDES = [
  { theme: "t-plum", kicker: "Chapter 2 · By the numbers", body: (
    <><p className="text-[15px] font-bold leading-tight">You two sent</p><p className="display mt-1 text-[3.4rem] leading-none text-[var(--accent)]">15,430</p><p className="mt-2 text-[15px] font-bold leading-snug">texts this year. That’s 42 a day.</p>
      <div className="mt-4 flex h-16 items-end gap-1">{[34, 40, 46, 43, 52, 60, 51, 58, 66, 55, 47, 62].map((h, i) => <span key={i} className="flex-1 rounded-t bg-[var(--fg)]" style={{ height: `${h}%`, opacity: i === 8 ? 1 : 0.35 }} />)}</div></>) },
  { theme: "t-coral", kicker: "Chapter 3 · How you talk", body: (
    <><p className="text-[15px] font-bold leading-tight">Who laughs more?</p>
      <div className="mt-3 space-y-2">{["Kemi", "Tobi"].map((n, i) => <div key={n} className="rounded-xl bg-[var(--soft)] px-3 py-2 text-[13px] font-extrabold">{n}</div>)}</div>
      <p className="mt-3 text-[13px] font-semibold leading-snug">Not quite. It was a tie: 1,710 laughs to 1,702.</p></>) },
  { theme: "t-night", kicker: "Chapter 4 · What you talked about", body: (
    <><p className="text-[15px] font-bold leading-tight">Mostly…</p>
      <div className="mt-3 space-y-2.5">{[["Food & plans", 31], ["Work stress", 22], ["Shows", 14]].map(([n, p]) => <div key={n as string}><div className="flex justify-between text-[13px] font-extrabold"><span>{n}</span><span>{p}%</span></div><div className="mt-1 h-1.5 rounded-full bg-[var(--soft)]"><div className="h-full rounded-full bg-[var(--fg)]" style={{ width: `${(p as number) * 2.6}%` }} /></div></div>)}</div></>) },
  { theme: "t-coral", kicker: "Chapter 5 · Group dynamics", body: (
    <><p className="text-[15px] font-bold leading-tight">Meet the cast</p>
      <div className="mt-3 space-y-2">{SAMPLE.cast.slice(0, 3).map(c => <div key={c.role} className="flex items-center gap-2.5 rounded-xl bg-[var(--soft)] px-2.5 py-2"><span className="text-xl">{c.emoji}</span><span className="min-w-0"><span className="kicker block text-[9px] opacity-70">{c.role}</span><span className="display block text-lg leading-tight">{c.name}</span></span></div>)}</div></>) },
  { theme: "t-plum", kicker: "Chat personality", body: (
    <><p className="text-[15px] font-bold leading-tight">If you two were a type…</p><p className="mt-4 text-6xl">🎭</p><p className="display mt-2 text-[2.1rem] leading-none">Comedy Club</p><p className="serif mt-3 text-[13px] italic opacity-85">Laughter showed up in 31% of texts.</p></>) },
]

export function PhoneReel() {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  const [play, setPlay] = useState(true)
  useEffect(() => {
    if (!play || reduce) return
    const t = setInterval(() => setI(x => (x + 1) % SLIDES.length), 3400)
    return () => clearInterval(t)
  }, [play, reduce])
  const s = SLIDES[i]
  return (
    <div className="mx-auto w-[min(100%,290px)]">
      <div className="relative rounded-[2.4rem] border-[7px] border-[#3a2b4d] bg-black p-0 shadow-2xl">
        <div className="relative aspect-[9/17] overflow-hidden rounded-[1.9rem]">
          <AnimatePresence mode="wait">
            <motion.div key={i} className={`slide ${s.theme} absolute inset-0 flex flex-col justify-center px-5`} initial={{ opacity: 0, y: reduce ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.45 }}>
              <p className="kicker mb-3 text-[9px] opacity-75">{s.kicker}</p>
              {s.body}
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-x-4 top-3 flex gap-1" aria-hidden>{SLIDES.map((_, k) => <span key={k} className={`h-[3px] flex-1 rounded-full ${k <= i ? "bg-[var(--fg)]" : "bg-[var(--fg)]/25"}`} style={{ color: "inherit" }} />)}</div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-3">
        <button type="button" onClick={() => setPlay(p => !p)} aria-label={play ? "Pause the preview" : "Play the preview"} className="grid size-9 place-items-center rounded-full bg-white/10">{play ? <Pause size={15} /> : <Play size={15} />}</button>
        <div className="flex gap-1.5" role="group" aria-label="Preview slides">
          {SLIDES.map((_, k) => <button key={k} type="button" aria-label={`Slide ${k + 1}`} aria-current={k === i} onClick={() => { setI(k); setPlay(false) }} className={`size-2.5 rounded-full ${k === i ? "bg-gold" : "bg-white/30"}`} />)}
        </div>
      </div>
      <p className="mt-3 text-center text-xs opacity-60">Sample slides, made-up chat.</p>
    </div>
  )
}

const KINDS: { id: CardKind; label: string }[] = [{ id: "year", label: "Our year" }, { id: "people", label: "The cast" }, { id: "records", label: "Records" }]

export function CardPreview() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [kind, setKind] = useState<CardKind>("year")
  const [pal, setPal] = useState(0)
  useEffect(() => {
    const draw = () => ref.current && drawCard(ref.current, SAMPLE, "grid", PALETTES[pal], kind)
    draw(); document.fonts?.ready.then(draw)
  }, [kind, pal])
  return (
    <div className="mx-auto flex w-[min(100%,330px)] flex-col items-center">
      <div className="flex gap-1 rounded-full bg-white/10 p-1" role="tablist" aria-label="Card type">
        {KINDS.map(k => <button key={k.id} type="button" role="tab" aria-selected={k.id === kind} onClick={() => setKind(k.id)} className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${k.id === kind ? "bg-cream text-plum" : ""}`}>{k.label}</button>)}
      </div>
      <canvas ref={ref} role="img" aria-label="A sample stats card made from a made-up chat" className="mt-4 block h-auto w-full rounded-[22px] shadow-2xl" />
      <div className="mt-4 flex gap-2" role="group" aria-label="Card colour">
        {PALETTES.map((p, k) => <button key={p.id} type="button" aria-label={p.label} aria-pressed={k === pal} onClick={() => setPal(k)} className={`size-7 rounded-full border-2 ${k === pal ? "scale-110 border-cream" : "border-transparent"}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.tiles[0]} 50%)` }} />)}
      </div>
    </div>
  )
}
