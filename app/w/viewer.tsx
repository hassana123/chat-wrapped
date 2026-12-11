"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Lock } from "lucide-react"
import type { Recap } from "@/lib/generic"
import { needsPass, open } from "@/lib/seal"
import { RecapDeck } from "../recap"

/** sealed: a short link's stored Wrapped (the key is in the #fragment). Without it, the whole Wrapped is in the fragment (older links). */
export default function Viewer({ sealed, missing }: { sealed?: string; missing?: boolean } = {}) {
  const [frag, setFrag] = useState<string | null>(null)
  const [recap, setRecap] = useState<Recap | null>(null)
  const [locked, setLocked] = useState(false)
  const [pass, setPass] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    const read = () => {
      if (missing) { setError("This Wrapped can’t be found. Check the link, or ask whoever sent it for a new one."); return }
      const hash = decodeURIComponent(location.hash.slice(1))
      const f = sealed ? (sealed.startsWith("p.") ? sealed : `${sealed}.${hash}`) : hash
      setFrag(f); setRecap(null); setError("")
      if (sealed && !sealed.startsWith("p.") && !hash) { setError("This link is missing its key (the part after #). Ask whoever sent it to copy the whole thing."); return }
      if (!f) { setError("This link is incomplete. Ask whoever sent it to copy the whole thing."); return }
      if (needsPass(f)) { setLocked(true); return }
      open(f).then(setRecap).catch(() => setError("This link is incomplete or damaged. Ask whoever sent it to copy the whole thing."))
    }
    read()
    window.addEventListener("hashchange", read)
    return () => window.removeEventListener("hashchange", read)
  }, [sealed, missing])

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!frag) return
    try { setRecap(await open(frag, pass)); setLocked(false); setError("") }
    catch { setError("That passcode doesn’t open this Wrapped.") }
  }

  if (recap) return <RecapDeck recap={recap} />
  return (
    <main className="grid min-h-dvh place-items-center bg-plum px-6 text-center text-cream">
      <div className="w-full max-w-sm">
        <p className="kicker text-gold">A private Wrapped</p>
        {locked ? (
          <form onSubmit={unlock} className="mt-6">
            <Lock className="mx-auto text-gold" />
            <h1 className="display mt-3 text-3xl">Passcode, please.</h1>
            <input autoFocus value={pass} onChange={e => setPass(e.target.value)} aria-label="Passcode" className="field mt-5 text-center" />
            <button type="submit" className="mt-3 w-full rounded-full bg-coral px-6 py-3.5 font-extrabold text-plum">Open</button>
          </form>
        ) : !error && <p className="mt-6 opacity-70" role="status">Opening…</p>}
        {error && <p role="alert" className="mt-4 text-sm text-coral">{error}</p>}
        <Link href="/" className="mt-10 inline-block text-sm font-bold underline underline-offset-4 opacity-70">Make your own Wrapped</Link>
      </div>
    </main>
  )
}
