"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Lock } from "lucide-react"
import type { Recap } from "@/lib/generic"
import { needsPass, open } from "@/lib/seal"
import { RecapDeck } from "../recap"

export default function Viewer({ link }: { link: { sealed: string; expiresAt: number } | null }) {
  const { sealed, expiresAt } = link ?? {}
  const [expired, setExpired] = useState(false)
  const [frag, setFrag] = useState<string | null>(null)
  const [recap, setRecap] = useState<Recap | null>(null)
  const [locked, setLocked] = useState(false)
  const [pass, setPass] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    if (!expiresAt) return
    const check = () => { if (Date.now() >= expiresAt) setExpired(true) }
    const timer = window.setTimeout(check, Math.max(0, expiresAt - Date.now()))
    document.addEventListener("visibilitychange", check)
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", check) }
  }, [expiresAt])

  useEffect(() => {
    if (!sealed || expired) return
    const read = () => {
      const hash = location.hash.slice(1)
      const f = needsPass(sealed) ? sealed : `${sealed}.${hash}`
      setFrag(f); setRecap(null); setError(""); setLocked(false)
      if (!needsPass(sealed) && !hash) { setError("This link is missing its key (the part after #). Ask whoever sent it to copy the whole thing."); return }
      if (needsPass(f)) { setLocked(true); return }
      open(f).then(setRecap).catch(() => setError("This link is incomplete or damaged. Ask whoever sent it to copy the whole thing."))
    }
    read()
    window.addEventListener("hashchange", read)
    return () => window.removeEventListener("hashchange", read)
  }, [sealed, expired])

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!frag) return
    try { setRecap(await open(frag, pass)); setLocked(false); setError("") }
    catch { setError("That passcode doesn’t open this Wrapped.") }
  }

  const unavailable = !link || expired
  if (recap && !unavailable) return <RecapDeck recap={recap} />
  return (
    <main className="grid min-h-dvh place-items-center bg-plum px-6 text-center text-cream">
      <div className="w-full max-w-sm">
        <p className="kicker text-gold">A private Wrapped</p>
        {unavailable ? (
          <div className="mt-6" role="status">
            <h1 className="display text-3xl">This Wrapped is unavailable.</h1>
            <p className="mt-3 text-sm">Viewing links expire after 24 hours. Ask whoever sent it to create a new one.</p>
          </div>
        ) : locked ? (
          <form onSubmit={unlock} className="mt-6">
            <Lock className="mx-auto text-gold" />
            <h1 className="display mt-3 text-3xl">Passcode, please.</h1>
            <input autoFocus value={pass} onChange={e => setPass(e.target.value)} aria-label="Passcode" className="field mt-5 text-center" />
            <button type="submit" className="mt-3 w-full rounded-full bg-coral px-6 py-3.5 font-extrabold text-plum">Open</button>
          </form>
        ) : !error && <p className="mt-6 opacity-70" role="status">Opening…</p>}
        {!unavailable && error && <p role="alert" className="mt-4 text-sm text-coral">{error}</p>}
        <Link href="/make" className="mt-10 inline-block text-sm font-bold underline underline-offset-4 opacity-70">Make your own Wrapped</Link>
      </div>
    </main>
  )
}
