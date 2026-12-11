"use client"
// A reusable full-screen story deck: cover → slides, with chapter progress,
// swipe / keyboard / button navigation, direction-aware transitions and an
// optional soundtrack that stays mounted across slides.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react"
import SoundtrackBar from "./soundtrack-bar"
import Player, { type PlayerHandle } from "./player"
import { ThemeContext } from "./theme"

export type DeckSlide = { id: string; chapter: string; render: (api: { replay: () => void }) => ReactNode }
const ease = [0.2, 0.7, 0.2, 1] as const

export default function Deck({ slides, chapters, cover, playlist, song, audio, onExit }: {
  slides: DeckSlide[]; chapters: string[]; cover: (begin: () => void) => ReactNode; playlist?: string; song?: string; audio?: string; onExit?: () => void
}) {
  const reduce = useReducedMotion()
  const [started, setStarted] = useState(false)
  const [[index, dir], setPos] = useState<[number, number]>([0, 1])
  const [theme, setTheme] = useState("t-plum")
  const player = useRef<PlayerHandle>(null)

  const replay = useCallback(() => setPos([0, -1]), [])
  const go = useCallback((to: number) => setPos(([i]) => {
    const t = Math.max(0, Math.min(slides.length - 1, to))
    return t === i ? [i, 1] : [t, t > i ? 1 : -1]
  }), [slides.length])
  const next = useCallback(() => go(index + 1), [go, index])
  const prev = useCallback(() => go(index - 1), [go, index])
  const begin = () => { player.current?.start(); setStarted(true); setPos([0, 1]) }

  useEffect(() => {
    if (!started) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : document.body
      if (t.closest("textarea, input, select, [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey) return
      if (["ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && t.tagName !== "BUTTON")) { e.preventDefault(); next() }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); prev() }
      else if (e.key === "Home") go(0)
      else if (e.key === "End") go(slides.length - 1)
      else if (e.key === "Escape" && onExit) onExit()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [started, next, prev, go, slides.length, onExit])

  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-nodrag], textarea, input, a, video")) { touch.current = null; return }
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
  const chapterIndex = slide ? chapters.indexOf(slide.chapter) : 0
  const progress = chapters.map(ch => {
    const ids = slides.map((s, i) => (s.chapter === ch ? i : -1)).filter(i => i >= 0)
    return ids.length ? ids.filter(i => i <= index).length / ids.length : 0
  })
  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { x: d > 0 ? "100%" : "-100%", opacity: 1 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { x: d > 0 ? "-28%" : "28%", opacity: 0 }),
  }

  return (
    <ThemeContext.Provider value={setTheme}>
      <main className="public-recap-deck fixed inset-0 z-50 overflow-hidden bg-plum select-none" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => (touch.current = null)}>
        {!started ? cover(begin) : slide ? (
          <>
            <AnimatePresence initial={false} custom={dir}>
              <motion.section key={slide.id} custom={dir} variants={variants} initial="enter" animate="center" exit="exit"
                transition={{ duration: reduce ? 0.2 : 0.5, ease }} className="absolute inset-0" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}: ${slide.chapter}`}>
                {slide.render({ replay })}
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
                  <div className="pointer-events-auto flex shrink-0 items-center gap-1" data-nodrag>
                    <span className="num mr-1 text-xs font-bold opacity-70" aria-live="polite">{index + 1}/{slides.length}</span>
                    <button type="button" onClick={replay} aria-label="Replay from the start" className="grid size-9 place-items-center rounded-full bg-[var(--fg)]/10"><RotateCcw size={15} /></button>
                    {onExit && <button type="button" onClick={onExit} aria-label="Close preview" className="grid size-9 place-items-center rounded-full bg-[var(--fg)]/10"><X size={16} /></button>}
                  </div>
                </div>
              </div>
            </header>
            <nav aria-label="Slides" data-nodrag className={`${theme} pointer-events-none fixed inset-x-0 top-1/2 z-20 mx-auto flex max-w-[644px] -translate-y-1/2 justify-between px-1.5`}>
              <button type="button" onClick={prev} disabled={index === 0} aria-label="Previous slide" className="pointer-events-auto grid size-11 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)] disabled:opacity-30"><ChevronLeft size={21} /></button>
              <button type="button" onClick={next} disabled={index === slides.length - 1} aria-label="Next slide" className="pointer-events-auto grid size-11 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)] disabled:opacity-30"><ChevronRight size={21} /></button>
            </nav>
          </>
        ) : null}
        {onExit && !started && (
          <button type="button" onClick={onExit} aria-label="Close preview" className="fixed right-4 top-4 z-40 grid size-10 place-items-center rounded-full bg-cream/15 text-cream"><X size={18} /></button>
        )}
        {/* A YouTube / YouTube Music link plays right here on the page (its own embedded player, started by the Begin button);
            only a direct audio file uses the plain audio bar. */}
        {audio ? <SoundtrackBar ref={player} audio={audio} /> : (playlist || song) ? <Player ref={player} playlist={playlist} song={song} /> : null}
      </main>
    </ThemeContext.Provider>
  )
}
