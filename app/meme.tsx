"use client"
// An original two-panel meme about how the number was obtained. Illustrated
// with type and emoji only, no borrowed meme images.
import { motion, useReducedMotion } from "framer-motion"

const pleas = ["please", "please 🙏", "PLEASE", "just her number", "I’ll be good", "please 🙏🙏🙏"]

export default function NumberMeme({ delay = 0.6 }: { delay?: number }) {
  const reduce = useReducedMotion()
  const d = (t: number) => (reduce ? 0 : delay + t)
  return (
    <motion.figure className="mx-auto w-full max-w-[360px] -rotate-1 overflow-hidden rounded-2xl bg-cream text-plum shadow-[0_24px_50px_-18px_rgba(0,0,0,.6)]"
      initial={{ opacity: 0, y: reduce ? 0 : 24, rotate: reduce ? -1 : -5 }} animate={{ opacity: 1, y: 0, rotate: -1 }} transition={{ duration: reduce ? 0.2 : 0.7, delay: d(0) }}>
      {/* Panel 1 */}
      <div className="border-b-4 border-plum p-4">
        <p className="display text-[15px] uppercase leading-[1.2] tracking-tight">Assad, seeing one (1) picture on a friend’s WhatsApp status:</p>
        <div className="mt-3 flex items-center gap-3">
          <div className="relative h-24 w-16 shrink-0 rounded-lg bg-plum p-1.5">
            <div className="flex gap-0.5">{[0, 1, 2].map(i => <span key={i} className={`h-0.5 flex-1 rounded ${i === 1 ? "bg-cream" : "bg-cream/30"}`} />)}</div>
            <div className="mt-2 grid h-[68px] place-items-center rounded bg-lilac text-2xl">✨</div>
          </div>
          <motion.span className="text-[56px] leading-none" aria-hidden
            animate={reduce ? {} : { scale: [1, 1.25, 1.1, 1.3, 1.15], x: [0, -6, 2, -8, -4] }} transition={{ duration: 1.4, delay: d(0.5), ease: "easeInOut" }}>👀</motion.span>
          <motion.span className="display text-[13px] uppercase leading-tight" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: d(1.4) }}>*zooms in*<br />*zooms in again*</motion.span>
        </div>
      </div>
      {/* Panel 2 */}
      <div className="p-4">
        <p className="display text-[15px] uppercase leading-[1.2] tracking-tight">Also Assad, to the friend:</p>
        <div className="mt-3 flex items-end gap-3">
          <motion.span className="text-[58px] leading-none" aria-hidden
            animate={reduce ? {} : { y: [0, -4, 0], rotate: [0, -4, 0] }} transition={{ duration: 0.6, delay: d(1.8), repeat: reduce ? 0 : 5 }}>🧎‍♂️</motion.span>
          <div className="relative min-h-[104px] flex-1 rounded-2xl rounded-bl-sm bg-plum px-3 py-2 text-cream">
            <ul className="flex flex-wrap gap-x-1.5 gap-y-0.5">
              {pleas.map((p, i) => (
                <motion.li key={p} className={`font-extrabold leading-tight ${i === pleas.length - 1 ? "text-gold text-[17px]" : i === 2 ? "text-coral text-[19px]" : "text-[14px]"}`}
                  initial={{ opacity: 0, scale: reduce ? 1 : 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: d(1.9 + i * 0.35), type: "spring", stiffness: 500, damping: 18 }}>{p}</motion.li>
              ))}
            </ul>
          </div>
        </div>
        <motion.p className="mt-3 text-right text-[12px] font-bold opacity-70" initial={{ opacity: 0 }} animate={{ opacity: 0.7 }} transition={{ delay: d(4.2) }}>
          the friend: 📱 …fine.
        </motion.p>
      </div>
      <figcaption className="sr-only">A two-panel meme: Assad sees one picture on a friend’s WhatsApp status, then begs the friend for Hassana’s number until she gives in.</figcaption>
    </motion.figure>
  )
}
