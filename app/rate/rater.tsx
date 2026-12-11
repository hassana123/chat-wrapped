"use client"
// Rate a real chat's picks, on this device only. The chat is read in a browser worker
// (nothing is uploaded or stored) and the labels file is saved to your own downloads.
// `npm run eval -- --chat chat.txt --labels labels.json` then scores the generator on it.
import { useEffect, useRef, useState } from "react"
import { Check, Download, EyeOff, Search, Shuffle, Unlink2 } from "lucide-react"
import type { Highlight, Recap } from "@/lib/generic"
import type { HLine } from "@/lib/generic"

type Verdict = "good" | "wrong" | "private"
type Cand = { id: string; from: string; title: string; day: string; lines: HLine[] }
type Hit = { i: number; who: number; text: string; day: string }

/** The line the moment is about: the marked one, else the longest. Labels quote it word for word. */
const keyLine = (c: Cand) => (c.lines.find(l => l.key) ?? [...c.lines].sort((a, b) => b.text.length - a.text.length)[0])?.text.trim() ?? ""

const candidates = (r: Recap, spare: Highlight[]): Cand[] => {
  const seen = new Set<string>(), out: Cand[] = []
  const push = (c: Cand) => { const k = keyLine(c); if (k && c.lines.length && !seen.has(k)) { seen.add(k); out.push(c) } }
  for (const h of r.highlights) push({ id: h.id, from: "Shown in the Wrapped", title: h.title, day: h.date, lines: h.lines })
  for (const h of spare) push({ id: h.id, from: "Spare pick", title: h.title, day: h.date, lines: h.lines })
  for (const t of r.crew?.threads ?? []) push({ id: t.id, from: "Biggest conversation", title: t.title || `${t.people} people, ${t.texts} texts`, day: t.day, lines: t.lines })
  return out
}

export default function Rater() {
  const worker = useRef<Worker | null>(null)
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const [people, setPeople] = useState<string[]>([])
  const [cands, setCands] = useState<Cand[]>([])
  const [running, setRunning] = useState<{ id: string; text: string; reply?: string; n: number }[]>([])
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({})
  const [runKeep, setRunKeep] = useState<Set<string>>(new Set())
  const [missed, setMissed] = useState<Hit[]>([])
  const [q, setQ] = useState("")
  const [found, setFound] = useState<Hit[]>([])
  const names = useRef<string[]>([])

  useEffect(() => {
    const w = new Worker(new URL("../../lib/gen-worker.ts", import.meta.url), { type: "module" })
    worker.current = w
    w.onmessage = (e: MessageEvent) => {
      const d = e.data
      if (String(d.type).startsWith("merge-")) return
      if (d.type === "error") { setBusy(""); setError(d.error); return }
      setError("")
      if (d.type === "choose") { w.postMessage({ type: "pick", id: d.conversations[0].id }); return }
      if (d.type === "loaded") {
        const ps = (d.people as { name: string }[]).map(p => p.name)
        names.current = ps; setPeople(ps)
        setBusy("Looking for moments…")
        w.postMessage({ type: "build", options: {
          names_in_file: ps, names: ps, modes: [], moods: [], style: "coral", range: [d.firstDay, d.lastDay], title: "", closing: "",
          sections: ["numbers", "talk", "highlights", "running", "threads"],
        } })
      } else if (d.type === "built") {
        const r = d.recap as Recap
        setCands(candidates(r, d.spare)); setRunning((r.running ?? []).map(x => ({ id: x.id, text: x.text, reply: x.reply, n: x.n })))
        setVerdicts({}); setRunKeep(new Set()); setMissed([]); setFound([]); setBusy("")
      } else if (d.type === "found") setFound(d.found)
    }
    w.onerror = () => { setBusy(""); setError("This browser couldn’t read the file.") }
    return () => w.terminate()
  }, [])

  const open = async (file: File) => {
    setError(""); setCands([]); setBusy("Reading the chat on this device…")
    const buffer = await file.arrayBuffer()
    worker.current?.postMessage({ type: "load", name: file.name, buffer }, [buffer])
  }
  const set = (id: string, v: Verdict) => setVerdicts(s => (s[id] === v ? Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)) : { ...s, [id]: v }))

  const labels = () => {
    const pick = (v: Verdict) => cands.filter(c => verdicts[c.id] === v).map(keyLine)
    return {
      goodPick: pick("good"), wrongContext: pick("wrong"), tooPrivate: pick("private"),
      missedBetter: missed.map(m => m.text.trim()),
      running: running.filter(r => runKeep.has(r.id)).map(r => r.text),
    }
  }
  const rated = Object.keys(verdicts).length
  const save = () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify(labels(), null, 2)], { type: "application/json" })), download: "labels.json" })
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const who = (i: number) => names.current[i] ?? `P${i + 1}`

  return (
    <main className="min-h-dvh bg-plum px-5 py-10 text-cream">
      <div className="mx-auto max-w-2xl">
        <p className="kicker text-gold">Wrapped Studio · accuracy</p>
        <h1 className="display mt-2 text-4xl">Rate the moments.</h1>
        <p className="mt-3 text-[15px] leading-relaxed opacity-85">
          Add a chat, then mark which picks you’d keep. It saves a <b>labels.json</b> for your own computer, and{" "}
          <code className="rounded bg-white/10 px-1.5 py-0.5 text-[13px]">npm run eval -- --chat chat.txt --labels labels.json</code> scores the generator against your taste.
          The chat is read in this browser tab only: nothing is uploaded or stored. Keep both files out of the repo
          (<code className="rounded bg-white/10 px-1.5 py-0.5 text-[13px]">eval/real/</code> is ignored), and only use chats everyone in them has agreed to.
        </p>
        <label className="mt-6 block cursor-pointer rounded-2xl border-2 border-dashed border-white/30 p-6 text-center text-sm font-bold">
          Choose a chat export (.zip, .txt, .json …)
          <input type="file" className="sr-only" accept=".zip,.txt,.json,.csv,.xml" onChange={e => e.target.files?.[0] && open(e.target.files[0])} />
        </label>
        {busy && <p role="status" className="mt-4 text-sm opacity-80">{busy}</p>}
        {error && <p role="alert" className="mt-4 text-sm text-coral">{error}</p>}

        {cands.length > 0 && <>
          <p className="mt-8 text-sm opacity-80">{people.join(" · ")}: {cands.length} candidate moments. {rated} rated.</p>
          <ol className="mt-3 space-y-4">
            {cands.map(c => (
              <li key={c.id} className="rounded-2xl bg-white/[.07] p-4">
                <p className="kicker opacity-70">{c.from} · {c.day}</p>
                <p className="mt-1 font-bold">{c.title}</p>
                <div className="mt-2 space-y-1 text-[14px]">
                  {c.lines.map((l, i) => <p key={i} className={l.key ? "font-bold" : "opacity-80"}><span className="opacity-60">{who(l.who)}:</span> {l.text}</p>)}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {([["good", "Keep", Check], ["wrong", "Wrong context", Unlink2], ["private", "Too private", EyeOff]] as const).map(([v, label, Icon]) => (
                    <button key={v} type="button" aria-pressed={verdicts[c.id] === v} onClick={() => set(c.id, v)} className={`chip ${verdicts[c.id] === v ? "on" : ""}`}><Icon size={14} /> {label}</button>
                  ))}
                </div>
              </li>
            ))}
          </ol>

          {running.length > 0 && <section className="mt-8">
            <h2 className="display text-2xl">Running jokes it found</h2>
            <p className="mt-1 text-sm opacity-75">Tick the ones that really are in-jokes or rituals.</p>
            <ul className="mt-3 space-y-2">
              {running.map(r => (
                <li key={r.id}><label className="flex cursor-pointer items-start gap-3 rounded-xl bg-white/[.07] p-3 text-[14px]">
                  <input type="checkbox" checked={runKeep.has(r.id)} onChange={() => setRunKeep(s => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n })} className="mt-1" />
                  <span><b>{r.text}</b>{r.reply ? ` → ${r.reply}` : ""} <span className="opacity-60">({r.n} times)</span></span>
                </label></li>
              ))}
            </ul>
          </section>}

          <section className="mt-8">
            <h2 className="display text-2xl">What did it miss?</h2>
            <p className="mt-1 text-sm opacity-75">Search for a moment you’d have picked. Matches stay on this device.</p>
            <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); worker.current?.postMessage({ type: "search", q }) }}>
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="A word or phrase from that moment" className="field flex-1" />
              <button type="submit" className="chip on"><Search size={14} /> Find</button>
            </form>
            <ul className="mt-3 space-y-1.5">
              {found.slice(0, 12).map(h => (
                <li key={h.i}><button type="button" onClick={() => setMissed(m => (m.some(x => x.i === h.i) ? m : [...m, h]))} className="w-full rounded-xl bg-white/[.07] p-3 text-left text-[14px]">
                  <span className="opacity-60">{h.day} · {who(h.who)}:</span> {h.text}
                </button></li>
              ))}
            </ul>
            {missed.length > 0 && <div className="mt-3">
              <p className="kicker opacity-70">Added as missed ({missed.length})</p>
              {missed.map(m => <p key={m.i} className="mt-1 flex items-start justify-between gap-3 text-[14px]"><span>“{m.text}”</span>
                <button type="button" aria-label="Remove" onClick={() => setMissed(s => s.filter(x => x.i !== m.i))} className="shrink-0 opacity-60">✕</button></p>)}
            </div>}
          </section>

          <button type="button" onClick={save} className="mt-8 inline-flex items-center gap-2 rounded-full bg-coral px-6 py-3.5 font-extrabold text-plum"><Download size={16} /> Save labels.json</button>
          <p className="mt-2 text-xs opacity-60"><Shuffle size={11} className="mr-1 inline" /> Rate at least 20 so the score means something.</p>
        </>}
      </div>
    </main>
  )
}
