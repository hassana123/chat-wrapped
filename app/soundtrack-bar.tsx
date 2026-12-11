"use client"

import { forwardRef, useImperativeHandle, useRef, useState } from "react"
import { ExternalLink, Music2, Pause, Play, Volume2, VolumeX } from "lucide-react"
import { audioUrl, playlistUrl, songUrl, type Soundtrack } from "@/lib/soundtrack"
import type { PlayerHandle } from "./player"

const control = "grid size-10 shrink-0 place-items-center rounded-full hover:bg-cream/10"

const SoundtrackBar = forwardRef<PlayerHandle, Soundtrack>(function SoundtrackBar({ audio, playlist, song }, ref) {
  const source = audio ? audioUrl(audio) : undefined
  const external = playlist ? playlistUrl(playlist) : song ? songUrl(song) : undefined
  const media = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [status, setStatus] = useState("Tap play to listen")

  const start = () => {
    const element = media.current
    if (element) void element.play().catch(() => {
      setStatus(element.error ? "Audio couldn’t load" : "Tap play to listen")
    })
  }

  useImperativeHandle(ref, () => ({ start }))

  if (!source && !external) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center">
      <div className="pointer-events-auto mb-[max(10px,env(safe-area-inset-bottom))] flex h-14 w-[min(92vw,360px)] items-center gap-2 rounded-full bg-plum/95 px-2 text-cream shadow-xl ring-1 ring-cream/15" data-nodrag>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cream/10"><Music2 aria-hidden="true" size={18} /></span>
        {source ? (
          <>
            <audio ref={media} src={source} preload="none" loop
              onPlaying={() => { setPlaying(true); setStatus("Playing") }}
              onWaiting={() => setStatus("Buffering…")}
              onPause={() => { setPlaying(false); setStatus("Paused") }}
              onError={() => { setPlaying(false); setStatus("Audio couldn’t load") }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">Soundtrack</p>
              <p className="truncate text-xs opacity-75" role="status">{status}</p>
            </div>
            <button type="button" onClick={() => media.current?.paused ? start() : media.current?.pause()} aria-label={playing ? "Pause music" : "Play music"} className={control}>
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button type="button" onClick={() => {
              const element = media.current
              if (element) { element.muted = !element.muted; setMuted(element.muted) }
            }} aria-label={muted ? "Unmute music" : "Mute music"} aria-pressed={muted} className={control}>
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </>
        ) : (
          <a href={external} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full px-2 py-2 hover:bg-cream/10">
            <span className="truncate text-sm font-bold">Open soundtrack in YouTube Music</span>
            <ExternalLink aria-hidden="true" size={16} className="shrink-0" />
          </a>
        )}
      </div>
    </div>
  )
})

export default SoundtrackBar
