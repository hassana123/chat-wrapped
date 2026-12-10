"use client"
import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { Download, FileText, RotateCcw } from "lucide-react"
import type { Stats } from "@/lib/analyze"
import { CARDS, buildReport, download, drawCard } from "@/lib/canvas"
import { CLOSING, type Memory } from "@/lib/story"
import { readLetter } from "./letter"
import { Details, Frame } from "./ui"

export default function Finale({ stats, memories, onReplay }: { stats: Stats; memories: Memory[]; onReplay: () => void }) {
  const reduce = useReducedMotion()
  const [busy, setBusy] = useState(false)
  const [cards, setCards] = useState<{ label: string; url: string; name: string }[]>([])
  const words = CLOSING.split(". ")

  const report = async () => {
    setBusy(true)
    try { download(await buildReport(stats, memories, readLetter()), "hassana-x-assad-wrapped.pdf") }
    finally { setBusy(false) }
  }
  const makeCards = () => {
    if (cards.length) return
    setCards(CARDS.map(c => ({ label: c.label, name: `wrapped-${c.kind}.png`, url: drawCard(c.kind, stats).toDataURL("image/png") })))
  }

  return (
    <Frame theme="t-plum">
      <p className="sr-only">{CLOSING}</p>
      <div aria-hidden className="serif text-[clamp(1.9rem,8.4vw,2.9rem)] font-medium italic leading-[1.22]">
        {words.map((w, i) => (
          <motion.span key={i} className="block" initial={{ opacity: 0, filter: reduce ? "none" : "blur(6px)" }} animate={{ opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: reduce ? 0.2 : 1.6, delay: reduce ? 0 : 0.6 + i * 2.2 }}>
            <span className={i === words.length - 1 ? "text-gold" : ""}>{w}{i < words.length - 1 ? "." : ""}</span>
          </motion.span>
        ))}
      </div>
      <motion.div className="mt-10 flex flex-wrap gap-2.5" data-nodrag initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 5.2, duration: 0.6 }}>
        <button type="button" onClick={onReplay} className="inline-flex items-center gap-2 rounded-full bg-cream px-5 py-3 text-sm font-extrabold text-plum"><RotateCcw size={16} /> Replay</button>
        <button type="button" onClick={report} disabled={busy} className="soft inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-extrabold disabled:opacity-60"><FileText size={16} /> {busy ? "Preparing…" : "Report (PDF)"}</button>
        <span onClickCapture={makeCards}>
          <Details label="Memory cards" title="Memory cards">
            <div className="grid grid-cols-3 gap-3">
              {cards.map(c => (
                <a key={c.name} href={c.url} download={c.name} className="group block text-center text-xs font-bold">
                  <img src={c.url} alt={c.label} className="w-full rounded-lg shadow-md transition group-hover:-translate-y-0.5" />
                  <span className="mt-1.5 inline-flex items-center gap-1"><Download size={12} /> {c.label}</span>
                </a>
              ))}
            </div>
          </Details>
        </span>
      </motion.div>
    </Frame>
  )
}
