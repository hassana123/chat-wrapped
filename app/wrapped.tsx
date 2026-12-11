"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react"
import type { Stats } from "@/lib/analyze"
import type { Recap } from "@/lib/generic"
import { PLAYLIST, type Memory } from "@/lib/story"
import Player, { type PlayerHandle } from "./player"
import { buildSlides, CHAPTERS } from "./slides"
import { ThemeContext } from "./theme"

const ease = [0.2, 0.7, 0.2, 1] as const

export default function Wrapped({ memories }: { memories: Memory[] }) {
  const reduce = useReducedMotion()
  const [stats, setStats] = useState<Stats | null>(null)
  const [recap, setRecap] = useState<Recap | null>(null)
  const [error, setError] = useState("")
  const [started, setStarted] = useState(false)
  const [[index, dir], setPos] = useState<[number, number]>([0, 1])
  const [theme, setTheme] = useState("t-plum")
  const player = useRef<PlayerHandle>(null)

  // Parse and analyse _chat.txt in a worker as soon as the page opens.
  useEffect(() => {
    const worker = new Worker(new URL("../lib/worker.ts", import.meta.url), { type: "module" })
    worker.onmessage = (e: MessageEvent<{ stats?: Stats; recap?: Recap; error?: string }>) => {
      if (e.data.stats) { setStats(e.data.stats); setRecap(e.data.recap ?? null) }
      else setError(e.data.error ?? "Something went wrong.")
      worker.terminate()
    }
    worker.onerror = () => { setError("The chat couldn’t be analysed in this browser."); worker.terminate() }
    worker.postMessage("start")
    return () => worker.terminate()
  }, [])

  const replay = useCallback(() => setPos([0, -1]), [])
  const slides = useMemo(() => (stats ? buildSlides(stats, memories, { replay, recap }) : []), [stats, memories, replay, recap])
  const go = useCallback((to: number) => setPos(([i]) => {
    const t = Math.max(0, Math.min(slides.length - 1, to))
    return t === i ? [i, 1] : [t, t > i ? 1 : -1]
  }), [slides.length])
  const next = useCallback(() => go(index + 1), [go, index])
  const prev = useCallback(() => go(index - 1), [go, index])

  const begin = () => {
    player.current?.start() // inside the click, so browsers allow sound
    setStarted(true)
    setPos([0, 1])
  }

  useEffect(() => {
    if (!started) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : document.body
      if (t.closest("textarea, input, [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey) return
      if (["ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && t.tagName !== "BUTTON")) { e.preventDefault(); next() }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); prev() }
      else if (e.key === "Home") go(0)
      else if (e.key === "End") go(slides.length - 1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [started, next, prev, go, slides.length])

  // Horizontal swipes change slides; vertical drags scroll the slide.
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-nodrag], textarea, a, video")) { touch.current = null; return }
    touch.current = { x: e.clientX, y: e.clientY, t: performance.now() }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const s = touch.current
    touch.current = null
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4 && performance.now() - s.t < 900) (dx < 0 ? next : prev)()
  }

  const slide = slides[index]
  const chapterIndex = slide ? CHAPTERS.indexOf(slide.chapter) : 0
  const progress = CHAPTERS.map(ch => {
    const ids = slides.map((s, i) => (s.chapter === ch ? i : -1)).filter(i => i >= 0)
    const done = ids.filter(i => i <= index).length
    return ids.length ? done / ids.length : 0
  })
  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { x: d > 0 ? "100%" : "-100%", opacity: 1 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { x: d > 0 ? "-28%" : "28%", opacity: 0 }),
  }

  return (
    <ThemeContext.Provider value={setTheme}>
      <main className="fixed inset-0 overflow-hidden bg-plum select-none" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => (touch.current = null)}>
        {!started ? (
          <Cover ready={!!stats} error={error} onBegin={begin} missing={stats?.missing ?? []} />
        ) : slide ? (
          <>
            <AnimatePresence initial={false} custom={dir}>
              <motion.section key={slide.id} custom={dir} variants={variants} initial="enter" animate="center" exit="exit"
                transition={{ duration: reduce ? 0.2 : 0.5, ease }} className="absolute inset-0" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}: ${slide.chapter}`}>
                {slide.render()}
              </motion.section>
            </AnimatePresence>
            <header className={`${theme} pointer-events-none fixed inset-x-0 top-0 z-30 px-4 pt-[max(12px,env(safe-area-inset-top))] text-[var(--fg)]`}>
              <div className="mx-auto max-w-[540px]">
                <div className="flex gap-1.5" aria-hidden>
                  {progress.map((f, i) => (
                    <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--fg)]/20">
                      <div className="h-full rounded-full bg-[var(--fg)] transition-[width] duration-500" style={{ width: `${f * 100}%` }} />
                    </div>
                  ))}
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <p className="kicker truncate opacity-80"><span className="num">{chapterIndex + 1}</span> · {slide.chapter}</p>
                  <nav className="pointer-events-auto flex shrink-0 items-center gap-1" aria-label="Slides" data-nodrag>
                    <span className="num mr-1 text-xs font-bold opacity-70" aria-live="polite">{index + 1}/{slides.length}</span>
                    <button type="button" onClick={replay} aria-label="Replay from the start" className="grid size-9 place-items-center rounded-full bg-[var(--fg)]/10"><RotateCcw size={15} /></button>
                    <button type="button" onClick={prev} disabled={index === 0} aria-label="Previous slide" className="grid size-9 place-items-center rounded-full bg-[var(--fg)]/10 disabled:opacity-30"><ChevronLeft size={18} /></button>
                    <button type="button" onClick={next} disabled={index === slides.length - 1} aria-label="Next slide" className="grid size-9 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)] disabled:opacity-30"><ChevronRight size={18} /></button>
                  </nav>
                </div>
              </div>
            </header>
          </>
        ) : null}
        {/* Mounted once, outside the slides, so changing slides never restarts a song. */}
        <Player ref={player} playlist={PLAYLIST} />
      </main>
    </ThemeContext.Provider>
  )
}

function Cover({ ready, error, onBegin, missing }: { ready: boolean; error: string; onBegin: () => void; missing: string[] }) {
  const reduce = useReducedMotion()
  const d = (t: number) => (reduce ? 0 : t)
  return (
    <div className="t-plum slide absolute inset-0 flex flex-col items-center justify-center overflow-hidden px-6 text-center">
      <svg className="pointer-events-none absolute left-1/2 top-1/2 w-[min(150vw,900px)] -translate-x-1/2 -translate-y-1/2" viewBox="-300 -140 600 280" aria-hidden>
        <motion.ellipse cx="0" cy="0" rx="270" ry="92" fill="none" stroke="#B69CFF" strokeWidth="1.2" transform="rotate(-14)"
          initial={{ pathLength: 0, opacity: 0.9 }} animate={{ pathLength: 1, opacity: 0.35 }}
          transition={{ pathLength: { duration: d(1.8), delay: d(1.3), ease: "easeInOut" }, opacity: { duration: d(1), delay: d(3.1) } }} />
      </svg>
      <p className="kicker relative text-gold"><span className="inline-block overflow-hidden"><motion.span className="inline-block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ delay: d(0.1), duration: d(0.6), ease }}>Dating Wrapped</motion.span></span></p>
      <h1 className="display relative mt-4 text-[clamp(3.6rem,19vw,8.5rem)] leading-[1.02]">
        <span className="block overflow-hidden pb-[0.06em]"><motion.span className="block" initial={{ y: reduce ? 0 : "105%", opacity: reduce ? 0 : 1 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: d(0.35), duration: d(0.9), ease }}>Hassana</motion.span></span>
        <motion.span className="serif block text-[0.45em] font-normal italic text-coral" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: d(0.85), duration: d(0.5) }}>×</motion.span>
        <span className="block overflow-hidden pb-[0.06em]"><motion.span className="block" initial={{ y: reduce ? 0 : "105%", opacity: reduce ? 0 : 1 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: d(1.05), duration: d(0.9), ease }}>Assad</motion.span></span>
      </h1>
      <motion.p className="relative mt-5 text-[15px] font-semibold tracking-wide opacity-80" initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ delay: d(2.4), duration: d(0.6) }}>
        10 September 2025 – 10 December 2026
      </motion.p>
      <motion.div className="relative mt-9 flex min-h-24 flex-col items-center" initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d(3.3), duration: d(0.6), ease }}>
        {error ? (
          <p role="alert" className="max-w-sm text-sm leading-relaxed text-coral">{error} Try reloading the page.</p>
        ) : (
          <>
            <button type="button" onClick={onBegin} disabled={!ready} data-nodrag
              className="rounded-full bg-coral px-9 py-4 text-lg font-extrabold text-plum shadow-[0_12px_40px_-10px_#FF5B65] transition enabled:hover:scale-[1.03] disabled:opacity-50">
              Begin Wrapped
            </button>
            <p className="mt-3 text-xs opacity-60" role="status">{ready ? "Swipe, tap the arrows or use your keyboard." : "Reading _chat.txt on this device…"}</p>
            {ready && missing.length > 0 && <p className="mt-1 text-xs text-gold">{missing.length} saved exchange(s) couldn’t be verified and were left out.</p>}
          </>
        )}
      </motion.div>
    </div>
  )
}
