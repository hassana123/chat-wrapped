"use client"
// While the chat is read and checked: the real status, then playful lines about
// what's being counted, and a strip of squares filling in.
import { useEffect, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"

const LINES = [
  "Counting every 😂…",
  "Finding who double-texts…",
  "Checking who stays up past midnight…",
  "Working out your busiest month…",
  "Looking for the conversations everyone joined…",
  "Seeing who leaves people on read…",
  "Picking the moments worth replaying…",
  "Almost there…",
]

export default function Busy({ text }: { text: string }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(-1)
  useEffect(() => {
    setI(-1)
    const t = setInterval(() => setI(x => Math.min(x + 1, LINES.length - 1)), 2200)
    return () => clearInterval(t)
  }, [text])
  const line = i < 0 ? text : LINES[i]
  return (
    <div role="status" className="mt-5 flex flex-col items-center gap-3 text-center">
      <span className="sr-only">{text}</span>
      <div aria-hidden className="grid grid-cols-12 gap-1">
        {Array.from({ length: 24 }, (_, k) => (
          <motion.span key={k} className="size-2.5 rounded-[3px] bg-gold"
            animate={reduce ? { opacity: 0.6 } : { opacity: [0.15, 1, 0.15] }}
            transition={reduce ? undefined : { duration: 1.6, repeat: Infinity, delay: ((k * 7) % 24) * 0.07 }} />
        ))}
      </div>
      <motion.p aria-hidden key={line} className="text-sm font-semibold text-gold" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>{line}</motion.p>
    </div>
  )
}
