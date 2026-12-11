"use client"
// Soundtrack: the YouTube IFrame Player API, given either a playlist ID (YouTube
// plays the tracks in the playlist's own order) or one song, which loops.
// - The player is created as soon as the page loads and starts playing right
//   away. Browsers don't allow sound before the visitor's first tap or key
//   press, so if sound is blocked it plays muted and turns the sound on at the
//   first tap anywhere (Begin Wrapped included). It lives outside the slides:
//   swiping never restarts it.
// - Each track plays for up to 60 s of actual playback, fades its volume over
//   the last 4 s, then YouTube is told to play the next track. Pausing or
//   buffering stops the clock.
// - A link to the playlist is always there in case YouTube won't play it here.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"
import { ExternalLink, Music2, Pause, Play, SkipForward, Volume2, VolumeX, X } from "lucide-react"
import { PREVIEW_MS, tick } from "@/lib/preview"
import { playlistUrl, songUrl, type Soundtrack } from "@/lib/soundtrack"
export { parseSoundtrack } from "@/lib/soundtrack"

type YTPlayer = {
  playVideo(): void; pauseVideo(): void; nextVideo(): void; mute(): void; unMute(): void; destroy(): void
  setVolume(v: number): void; getVolume(): number; getPlaylistIndex(): number; setLoop(loop: boolean): void
  getVideoData?(): { title?: string }
}
type YTEvent = { target: YTPlayer; data: number }
type YTNamespace = { Player: new (el: HTMLElement, opts: object) => YTPlayer }
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

const ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3

let api: Promise<YTNamespace> | undefined
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  api ??= new Promise<YTNamespace>((resolve, reject) => {
    const script = document.createElement("script")
    const fail = () => { window.clearTimeout(timer); script.remove(); api = undefined; delete window.onYouTubeIframeAPIReady; reject(new Error("YouTube unavailable")) }
    const timer = window.setTimeout(fail, 12_000)
    window.onYouTubeIframeAPIReady = () => { window.clearTimeout(timer); resolve(window.YT!) }
    script.src = "https://www.youtube.com/iframe_api"
    script.onerror = fail
    document.head.appendChild(script)
  })
  return api
}

export type PlayerHandle = { start(): void }

const Player = forwardRef<PlayerHandle, Soundtrack>(function Player({ playlist, song }, ref) {
  const link = playlist ? playlistUrl(playlist) : songUrl(song ?? "")
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const state = useRef(-1)
  const elapsed = useRef(0)
  const volume = useRef<number | null>(null) // the volume before the fade began
  const track = useRef(-1)
  const errors = useRef(0)
  const userMuted = useRef(false)
  const wantSound = useRef(false) // Begin was tapped before the player was ready
  const [waiting, setWaiting] = useState(false) // playing muted until the first tap
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [status, setStatus] = useState("Loading soundtrack…")
  const [progress, setProgress] = useState(0)
  const [failed, setFailed] = useState(false)

  /** Sound on (unless the visitor muted it) and play. Works only after a tap. */
  const soundOn = () => {
    const p = player.current
    // The player object exists a moment before YouTube says it's ready; remember the tap and finish in onReady.
    if (!p || typeof p.unMute !== "function") { wantSound.current = true; return }
    if (!userMuted.current) { p.unMute(); setMuted(false) }
    p.playVideo()
    setWaiting(false)
  }
  useImperativeHandle(ref, () => ({ start: soundOn }))

  /** The browser refused sound: keep the music going, muted, until the first tap. */
  const playMuted = (p: YTPlayer) => {
    p.mute(); p.playVideo()
    setWaiting(true)
  }

  // Create the player as soon as the page loads, and start playing.
  useEffect(() => {
    if (!host.current) return
    const element = host.current
    let cancelled = false
    setStatus("Connecting to YouTube…")
    loadApi().then(YT => {
      if (cancelled) return
      const node = document.createElement("div")
      element.appendChild(node)
      player.current = new YT.Player(node, {
        width: "100%", height: "100%",
        // A playlist plays in its own order; a single song loops (YouTube needs playlist=<id> for that).
        ...(playlist ? {} : { videoId: song }),
        playerVars: playlist
          ? { listType: "playlist", list: playlist, playsinline: 1, rel: 0, origin: location.origin }
          : { loop: 1, playlist: song, playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: ({ target }: YTEvent) => {
            if (playlist) target.setLoop(true)
            setReady(true)
            if (wantSound.current) { wantSound.current = false; soundOn(); return }
            target.playVideo()
            // Some browsers block silently instead of firing onAutoplayBlocked.
            window.setTimeout(() => { if (player.current === target && state.current !== PLAYING && state.current !== BUFFERING) playMuted(target) }, 2500)
          },
          onStateChange: ({ target, data }: YTEvent) => {
            state.current = data
            setPlaying(data === PLAYING)
            if (data === PLAYING) {
              errors.current = 0
              setFailed(false)
              const index = target.getPlaylistIndex()
              if (index !== track.current) { track.current = index; elapsed.current = 0 }
              if (volume.current !== null) { target.setVolume(volume.current); volume.current = null } // restore after a fade
              setTitle(target.getVideoData?.().title ?? "")
              setStatus(playlist ? "1-minute previews" : "Our song")
            } else if (data === PAUSED) setStatus("Paused")
            else if (data === BUFFERING) setStatus("Buffering…")
            else if (data === ENDED) elapsed.current = 0
          },
          onAutoplayBlocked: ({ target }: YTEvent) => playMuted(target),
          onError: ({ target }: YTEvent) => {
            // This track can't be played in an embed: skip it, and after a few in a row point to the playlist.
            errors.current++
            setTitle("")
            if (errors.current >= 4) { setFailed(true); setStatus("YouTube won’t play it here"); return }
            setStatus("Track unavailable here, skipping…")
            window.setTimeout(() => target.nextVideo(), 800)
          },
        },
      })
    }).catch(() => { if (!cancelled) { setFailed(true); setStatus("YouTube couldn’t load") } })
    return () => { cancelled = true; player.current?.destroy(); player.current = null; element.replaceChildren() }
  }, [playlist, song])

  // Preview clock: only time spent actually playing counts.
  useEffect(() => {
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now(), dt = now - last
      last = now
      const p = player.current
      if (!p || state.current !== PLAYING || !playlist) return // one song just plays (and loops)
      const t = tick(elapsed.current, dt, true)
      elapsed.current = t.elapsed
      if (t.advance) {
        elapsed.current = 0
        p.nextVideo() // volume is restored when the next track starts playing
      } else if (t.volume < 1) {
        volume.current ??= p.getVolume()
        p.setVolume(Math.round(volume.current * t.volume))
      }
      setProgress(elapsed.current / PREVIEW_MS)
    }, 200)
    return () => window.clearInterval(id)
  }, [playlist])

  // The first tap or key press anywhere turns the sound on.
  useEffect(() => {
    if (!waiting) return
    const on = () => soundOn()
    window.addEventListener("pointerdown", on, { once: true, capture: true })
    window.addEventListener("keydown", on, { once: true, capture: true })
    return () => { window.removeEventListener("pointerdown", on, true); window.removeEventListener("keydown", on, true) }
  })

  const toggle = () => {
    const p = player.current
    if (!p || !ready) return
    if (playing || state.current === BUFFERING) p.pauseVideo(); else soundOn()
  }
  const skip = () => { const p = player.current; if (!p) return; elapsed.current = 0; p.nextVideo() }
  const toggleMute = () => {
    const p = player.current
    const next = !(muted || waiting)
    userMuted.current = next
    setWaiting(false)
    if (p) { if (next) p.mute(); else p.unMute() }
    setMuted(next)
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center">
      {/* The embedded player stays mounted; this panel only slides in and out of view. */}
      <div aria-hidden={!open} className={`pointer-events-auto mb-2 w-[min(92vw,360px)] overflow-hidden rounded-2xl bg-plum shadow-2xl ring-1 ring-cream/15 transition-transform duration-300 ${open ? "translate-y-0" : "translate-y-[140%]"}`}>
        <div className="flex items-center justify-between px-3 py-2 text-cream">
          <span className="kicker">YouTube player</span>
          <button type="button" onClick={() => setOpen(false)} aria-label="Hide video player" className="rounded-full p-1 hover:bg-cream/10"><X size={16} /></button>
        </div>
        <div ref={host} className="aspect-video w-full bg-black [&>iframe]:h-full [&>iframe]:w-full" />
        <a href={link} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gold hover:underline">Open in YouTube Music <ExternalLink size={12} /></a>
      </div>
      <div className="pointer-events-auto mb-[max(10px,env(safe-area-inset-bottom))] flex h-14 w-[min(92vw,360px)] items-center gap-1 rounded-full bg-plum/92 pl-1.5 pr-2 text-cream shadow-xl ring-1 ring-cream/15 backdrop-blur" data-nodrag>
        <button type="button" onClick={() => setOpen(o => !o)} aria-label={open ? "Hide video player" : "Show video player"} aria-expanded={open}
          className="relative grid size-11 shrink-0 place-items-center rounded-full bg-cream/10">
          <Music2 size={18} className={playing ? "animate-[spin_6s_linear_infinite]" : ""} />
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="20" fill="none" stroke="#FFD66B" strokeWidth="2" strokeDasharray={`${progress * 125.7} 200`} /></svg>
        </button>
        <div className="min-w-0 flex-1 px-1" role="status" aria-live="polite">
          {failed ? (
            <a href={link} target="_blank" rel="noreferrer" className="flex items-center gap-1 whitespace-nowrap text-sm font-bold text-gold underline">Open in YouTube Music <ExternalLink size={13} /></a>
          ) : (
            <p className="truncate text-sm font-bold leading-tight">{title || "Our soundtrack"}</p>
          )}
          <p className={`truncate text-[11px] leading-tight ${waiting ? "font-bold text-gold" : "opacity-60"}`}>{waiting ? "Tap anywhere to turn the sound on" : status}</p>
        </div>
        <button type="button" onClick={toggle} aria-label={playing ? "Pause music" : "Play music"} className="grid size-10 place-items-center rounded-full hover:bg-cream/10">{playing ? <Pause size={18} /> : <Play size={18} />}</button>
        <button type="button" onClick={skip} disabled={!ready} aria-label="Next track" className="grid size-10 place-items-center rounded-full hover:bg-cream/10 disabled:opacity-40"><SkipForward size={18} /></button>
        <button type="button" onClick={toggleMute} aria-label={muted || waiting ? "Unmute music" : "Mute music"} aria-pressed={muted || waiting} className="grid size-10 place-items-center rounded-full hover:bg-cream/10">{muted || waiting ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
      </div>
    </div>
  )
})
export default Player
