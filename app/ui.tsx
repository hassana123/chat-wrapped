"use client"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Check, ChevronDown, X } from "lucide-react"
import { clock, fmt, longDate } from "@/lib/story"
import { useReportTheme } from "./theme"

const ease = [0.2, 0.7, 0.2, 1] as const

/** Full-height slide with room for the top bar and the player. Scrolls if the content is taller than the screen. */
export function Frame({ theme, children, align = "center", wide = false }: { theme: string; children: ReactNode; align?: "center" | "top"; wide?: boolean }) {
  useReportTheme(theme)
  return (
    <div className={`slide ${theme} absolute inset-0`}>
      <div className="scroll-y h-full">
        <div className={`slide-content mx-auto flex min-h-full w-full ${wide ? "max-w-[720px]" : "max-w-[540px]"} flex-col px-6 pb-[104px] pt-[92px] ${align === "center" ? "justify-center" : "justify-start"}`}>
          {children}
        </div>
      </div>
    </div>
  )
}

export function Rise({ children, delay = 0, className = "", y = 16 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={className} initial={{ opacity: 0, y: reduce ? 0 : y }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0.2 : 0.55, delay: reduce ? 0 : delay, ease }}>
      {children}
    </motion.div>
  )
}

/** Soft masked reveal: the text rises out of its own line box. */
export function Mask({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <span className={`inline-block overflow-hidden pb-[0.12em] align-bottom ${className}`}>
      <motion.span className="inline-block" initial={{ y: reduce ? 0 : "105%", opacity: reduce ? 0 : 1 }} animate={{ y: 0, opacity: 1 }}
        transition={{ duration: reduce ? 0.2 : 0.8, delay: reduce ? 0 : delay, ease }}>{children}</motion.span>
    </span>
  )
}

/** Counts up with tabular digits. The final value reserves the width so nothing shifts. */
export function CountUp({ value, delay = 0.2, duration = 1.4, className = "", suffix = "" }: { value: number; delay?: number; duration?: number; className?: string; suffix?: string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? value : 0)
  useEffect(() => {
    if (reduce) { setShown(value); return }
    let raf = 0
    const start = performance.now() + delay * 1000
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / (duration * 1000)))
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, delay, duration, reduce])
  return (
    <span className={`num relative inline-grid ${className}`} aria-label={fmt(value) + suffix}>
      <span className="invisible col-start-1 row-start-1" aria-hidden>{fmt(value)}{suffix}</span>
      <span className="col-start-1 row-start-1 text-left" aria-hidden>{fmt(shown)}{suffix}</span>
    </span>
  )
}

export function Kicker({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return <Rise delay={delay}><p className="kicker opacity-75">{children}</p></Rise>
}

/** Bottom sheet for supporting breakdowns. */
export function Details({ label = "See the breakdown", title, children }: { label?: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-nodrag className="soft mt-6 inline-flex items-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-bold">
        {label} <ChevronDown size={15} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-plum/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} data-nodrag>
            <motion.div role="dialog" aria-modal aria-label={title} className="t-cream slide scroll-y max-h-[80dvh] w-full max-w-[540px] rounded-t-3xl px-6 pb-10 pt-5"
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.35, ease }} onClick={e => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between gap-4">
                <h3 className="text-lg font-extrabold leading-tight">{title}</h3>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="soft grid size-9 shrink-0 place-items-center rounded-full"><X size={17} /></button>
              </div>
              <div className="space-y-3 text-[15px] leading-relaxed">{children}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export function Row({ label, a, b, note }: { label: string; a: ReactNode; b?: ReactNode; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-plum/10 pb-2">
      <span>{label}{note && <span className="block text-xs opacity-60">{note}</span>}</span>
      <span className="num shrink-0 text-right font-bold">{a}{b !== undefined && <span className="opacity-60"> · {b}</span>}</span>
    </div>
  )
}

/* ---------- Chat exchange ---------- */

/** Any two-person exchange: senders are display names. */
export type ChatEx = { title: string; note?: string; date: string; lines: { sender: string; text: string; at: number; key: boolean; skipped: number }[] }

export function Chat({ ex, delay = 0.3, compact = false, right = "Hassana" }: { ex: ChatEx; delay?: number; compact?: boolean; right?: string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? ex.lines.length : 0)
  const [marked, setMarked] = useState(!!reduce)
  const all = shown >= ex.lines.length
  const list = useRef<HTMLOListElement>(null)
  // Keep the newest bubble in view, so the highlighted line is on screen when it lands.
  useEffect(() => {
    if (shown < 2 || all && reduce) return
    const li = list.current?.children[shown - 1] as HTMLElement | undefined
    li?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })
  }, [shown, all, reduce])
  useEffect(() => {
    if (reduce) return
    const timers: number[] = []
    let t = delay * 1000
    ex.lines.forEach((l, i) => {
      timers.push(window.setTimeout(() => setShown(s => Math.max(s, i + 1)), t))
      t += Math.min(1500, 450 + l.text.length * 9) // longer messages get more reading time
    })
    timers.push(window.setTimeout(() => setMarked(true), t + 150))
    return () => timers.forEach(clearTimeout)
  }, [ex, delay, reduce])
  useEffect(() => { if (all && !marked) { const id = window.setTimeout(() => setMarked(true), 450); return () => clearTimeout(id) } }, [all, marked])

  return (
    <div className="w-full">
      <ol ref={list} className={`flex flex-col ${compact ? "gap-1.5" : "gap-2"}`} aria-label={`${ex.title}, ${longDate(ex.date)}`}>
        {ex.lines.map((l, i) => {
          const mine = l.sender === right
          const prev = ex.lines[i - 1]
          const showName = !prev || prev.sender !== l.sender || l.skipped > 0
          return (
            <motion.li key={i} className={`flex scroll-mb-[120px] flex-col ${mine ? "items-end" : "items-start"}`}
              initial={false} animate={{ opacity: i < shown ? 1 : 0, y: i < shown ? 0 : 10 }} transition={{ duration: reduce ? 0 : 0.35, ease }} aria-hidden={i >= shown}>
              {l.skipped > 0 && <span className="my-1 self-center text-[11px] font-semibold opacity-55">· · · {l.skipped} {l.skipped === 1 ? "text" : "texts"} later · · ·</span>}
              {showName && <span className="mb-0.5 px-2 text-[11px] font-bold uppercase tracking-wider opacity-60">{l.sender} · {clock(l.at)}</span>}
              <p className={`max-w-[86%] whitespace-pre-wrap break-words rounded-[20px] px-4 py-2.5 text-[15px] leading-[1.45] ${mine ? "rounded-br-md bg-[var(--fg)] text-[var(--bg)]" : "soft rounded-bl-md"} ${l.key ? "font-semibold" : ""}`}>
                {l.key ? <span className={`marker ${marked ? "on" : ""}`}>{l.text}</span> : l.text}
              </p>
            </motion.li>
          )
        })}
      </ol>
      {!all && (
        <button type="button" data-nodrag onClick={() => setShown(ex.lines.length)} className="mt-3 text-xs font-bold underline underline-offset-4 opacity-70">Read it all at once</button>
      )}
    </div>
  )
}

export function ChatHeader({ ex, kicker }: { ex: ChatEx; kicker?: string }) {
  return (
    <div className="mb-5">
      <Kicker>{kicker ?? longDate(ex.date)}</Kicker>
      <Rise delay={0.1}><h2 className="display mt-2 text-[clamp(1.9rem,8vw,2.6rem)] leading-[1.06]">{ex.title}</h2></Rise>
      {ex.note && <Rise delay={0.2}><p className="serif mt-2 text-[15px] italic leading-snug opacity-80">{ex.note}</p></Rise>}
    </div>
  )
}

/* ---------- Guess and reveal ---------- */

export function HeadToHead({ question, values, unit, reveal, delay = 0.3, names = ["Hassana", "Assad"] }: {
  question: string; values: Record<string, number>; unit: string; reveal: (guess: string | null) => ReactNode; delay?: number; names?: [string, string]
}) {
  const reduce = useReducedMotion()
  const [guess, setGuess] = useState<string | null | undefined>(undefined)
  const done = guess !== undefined
  const [a, b] = names
  const max = Math.max(values[a], values[b], 1)
  const winner = values[a] >= values[b] ? a : b
  return (
    <div>
      <Rise delay={delay}><h2 className="display text-[clamp(2rem,9vw,3rem)] leading-[1.05]">{question}</h2></Rise>
      <div className="mt-7 space-y-4">
        {names.map((p, i) => (
          <Rise key={p} delay={delay + 0.15 + i * 0.08}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm font-bold">
              <span>{p}{done && p === winner && <span className="accent ml-2">★</span>}</span>
              <span className="num">{done ? `${fmt(values[p])} ${unit}` : "?"}</span>
            </div>
            <div className="soft h-4 overflow-hidden rounded-full">
              <motion.div className="h-full rounded-full bg-[var(--fg)]" initial={{ width: "50%" }}
                animate={{ width: done ? `${Math.max(4, (values[p] / max) * 100)}%` : "50%", opacity: done && p !== winner ? 0.45 : 1 }}
                transition={{ duration: reduce ? 0 : 0.9, ease }} />
            </div>
          </Rise>
        ))}
      </div>
      {!done ? (
        <Rise delay={delay + 0.4} className="mt-7 flex flex-wrap gap-2" >
          <span className="sr-only">Your guess:</span>
          {names.map(p => (
            <button key={p} type="button" data-nodrag onClick={() => setGuess(p)} className="rounded-full bg-[var(--fg)] px-5 py-3 text-sm font-extrabold text-[var(--bg)]">{p}</button>
          ))}
          <button type="button" data-nodrag onClick={() => setGuess(null)} className="rounded-full px-4 py-3 text-sm font-bold underline underline-offset-4 opacity-75">Just tell me</button>
        </Rise>
      ) : (
        <Rise delay={0.5} className="mt-7">
          {guess && <p className="kicker accent mb-2">{guess === winner ? "Correct." : "Not quite."}</p>}
          {reveal(guess)}
        </Rise>
      )}
    </div>
  )
}

export function Choice({ question, options, answer, reveal, delay = 0.3, markAnswer = false }: { question: ReactNode; options: string[]; answer: string; reveal: ReactNode; delay?: number; markAnswer?: boolean }) {
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const done = picked !== undefined
  return (
    <div>
      <Rise delay={delay}><h2 className="display text-[clamp(2rem,9vw,3rem)] leading-[1.05]">{question}</h2></Rise>
      <Rise delay={delay + 0.2} className="mt-6 grid grid-cols-2 gap-2.5">
        {options.map(o => {
          const right = done && o === answer, wrong = done && picked === o && o !== answer
          return (
            <button key={o} type="button" data-nodrag disabled={done} onClick={() => setPicked(o)}
              className={`rounded-2xl py-4 text-3xl font-extrabold transition ${right ? "bg-[var(--fg)] text-[var(--bg)] scale-[1.03]" : "soft"} ${wrong ? markAnswer ? "opacity-60" : "opacity-40 line-through" : ""} ${done && !right && !wrong ? "opacity-50" : ""} ${markAnswer ? "px-2" : "px-4"}`}>
              {o}
              {markAnswer && right && <span className="mt-1 flex items-center justify-center gap-1 text-xs"><Check size={14} aria-hidden="true" /> Correct</span>}
              {markAnswer && wrong && <span className="mt-1 block text-xs">Your guess</span>}
            </button>
          )
        })}
      </Rise>
      {!done
        ? <Rise delay={delay + 0.35}><button type="button" data-nodrag onClick={() => setPicked(null)} className="mt-4 text-sm font-bold underline underline-offset-4 opacity-75">Just tell me</button></Rise>
        : <Rise delay={0.25} className="mt-6">{picked && !markAnswer && <p className="kicker accent mb-2">{picked === answer ? "Correct." : "Not quite."}</p>}{reveal}</Rise>}
    </div>
  )
}

/* ---------- Award ---------- */

export function Award({ name, winner, children, special = false, pick = "Hassana’s personal pick" }: { name: string; winner: string; children: ReactNode; special?: boolean; pick?: string }) {
  const reduce = useReducedMotion()
  return (
    <div className="flex flex-col items-start">
      <Kicker>{special ? pick : "Award"}</Kicker>
      <motion.div className="stamp mt-5 -rotate-3 px-5 py-5"
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 2.1, rotate: -14 }} animate={{ opacity: 1, scale: 1, rotate: -3 }}
        transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 520, damping: 22, delay: 0.35 }}>
        <p className="display text-[clamp(1.9rem,8.5vw,2.9rem)] uppercase leading-[1.02]">{name}</p>
        <p className="kicker mt-3">Awarded to <span className="accent">{winner}</span></p>
      </motion.div>
      <Rise delay={0.85} className="mt-7 w-full">{children}</Rise>
    </div>
  )
}

/* ---------- Scrapbook media ---------- */

export function Polaroid({ src, video, caption, tilt = -3, delay = 0.2, className = "" }: { src?: string; video?: string; caption?: string; tilt?: number; delay?: number; className?: string }) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLVideoElement>(null)
  return (
    <motion.figure className={`bg-cream p-2.5 pb-3 text-plum shadow-[0_18px_40px_-12px_rgba(0,0,0,.45)] ${className}`}
      initial={reduce ? { opacity: 0 } : { opacity: 0, rotate: tilt * 3, y: 30, clipPath: "inset(0 0 100% 0)" }}
      animate={{ opacity: 1, rotate: tilt, y: 0, clipPath: "inset(0 0 0% 0)" }}
      transition={{ duration: reduce ? 0.2 : 0.9, delay: reduce ? 0 : delay, ease }}
      onAnimationComplete={() => { ref.current?.play().catch(() => {}) }}>
      {video
        ? <video ref={ref} src={video} poster={src} muted loop playsInline preload="metadata" className="aspect-[4/5] w-full bg-plum object-cover" aria-label={caption} />
        : src && <img src={src} alt={caption ?? ""} loading="lazy" className="aspect-[4/5] w-full bg-plum/10 object-cover" />}
      {caption && <figcaption className="serif mt-2 px-1 text-[13px] italic leading-snug">{caption}</figcaption>}
    </motion.figure>
  )
}
