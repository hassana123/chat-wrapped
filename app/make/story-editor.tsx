"use client"
// The maker's say over the story: keep or untick each pick, pin a favourite so
// it comes first, swap a weak pick for the next-best real exchange, and add a
// moment the rules can't know is funny (searched on this device, never sent).
import { useEffect, useState } from "react"
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Shuffle, Star } from "lucide-react"
import type { HLine, Highlight, Recap } from "@/lib/generic"
import { shortDate } from "@/lib/story"

type Found = { i: number; who: number; text: string; day: string }
type Draft = { i: number; editId?: string; before: number; after: number; canBefore: boolean; canAfter: boolean; lines: HLine[]; day: string; title: string; note: string }

export default function StoryEditor({ recap, setRecap, pool, dropped, toggle, worker, onChange }: {
  recap: Recap
  setRecap: (r: Recap) => void
  /** Spare real exchanges, best first, that can replace a pick. */
  pool: Highlight[]
  dropped: Set<string>
  toggle: (id: string) => void
  worker: Worker | null
  onChange: () => void
}) {
  const [q, setQ] = useState("")
  const [found, setFound] = useState<Found[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const names = recap.names

  // Search and excerpts are answered by the worker that holds the chat.
  useEffect(() => {
    if (!worker) return
    const on = (e: MessageEvent) => {
      const d = e.data
      if (d.type === "found") setFound(d.found)
      if (d.type === "excerpt") setDraft(cur => ({
        title: cur && cur.i === d.i && cur.editId === d.editId ? cur.title : "",
        note: cur && cur.i === d.i && cur.editId === d.editId ? cur.note : "",
        ...d,
      }))
    }
    worker.addEventListener("message", on)
    return () => worker.removeEventListener("message", on)
  }, [worker])

  const update = (highlights: Highlight[]) => { setRecap({ ...recap, highlights }); onChange() }
  const patch = (id: string, change: Partial<Highlight>) => update(recap.highlights.map(h => (h.id === id ? { ...h, ...change } : h)))
  const swap = (h: Highlight) => {
    const next = pool.find(x => x.kind === h.kind) ?? pool[0]
    if (next) update(recap.highlights.map(x => (x.id === h.id ? next : x)))
  }
  const excerpt = (i: number, before = 2, after = 2, editId?: string) => worker?.postMessage({ type: "excerpt", i, before, after, editId })
  const wrongContext = (h: Highlight) => {
    const anchor = h.lines.find(l => l.key)
    if (anchor) worker?.postMessage({ type: "excerpt", anchor, editId: h.id, before: 0, after: 0 })
  }
  const search = (e: React.FormEvent) => { e.preventDefault(); if (q.trim().length >= 2) { setDraft(null); worker?.postMessage({ type: "search", q }) } }
  const addDraft = () => {
    if (!draft) return
    if (draft.editId) {
      patch(draft.editId, { kind: "pick", title: draft.title.trim() || "A moment from the chat", note: draft.note.trim(), date: draft.day, lines: draft.lines })
      setDraft(null)
      return
    }
    const h: Highlight = { id: `pick-${draft.lines.find(l => l.key)?.at ?? draft.i}`, kind: "pick", title: draft.title.trim() || "One only we get", note: draft.note.trim(), date: draft.day, lines: draft.lines, pinned: true }
    update([...recap.highlights.filter(x => x.id !== h.id), h])
    setDraft(null); setFound(null); setQ("")
  }
  const running = recap.running ?? []
  const editor = (d: Draft) => (
    <div className="mt-3 rounded-xl bg-cream/5 p-2.5">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => excerpt(d.i, d.before + 1, d.after, d.editId)} disabled={!d.canBefore} className="chip text-xs disabled:opacity-40"><ArrowUp size={12} /> Earlier</button>
        <button type="button" onClick={() => excerpt(d.i, d.before, d.after + 1, d.editId)} disabled={!d.canAfter} className="chip text-xs disabled:opacity-40"><ArrowDown size={12} /> Later</button>
        <button type="button" onClick={() => excerpt(d.i, d.before - 1, d.after, d.editId)} disabled={!d.before} className="chip text-xs disabled:opacity-40">− top</button>
        <button type="button" onClick={() => excerpt(d.i, d.before, d.after - 1, d.editId)} disabled={!d.after} className="chip text-xs disabled:opacity-40">− bottom</button>
      </div>
      <ul className="my-2 space-y-0.5 text-[13px] leading-snug">
        {d.lines.map((l, i) => <li key={i} className={`break-words ${l.key ? "text-gold" : "opacity-75"}`}><b>{names[l.who]}:</b> {l.text}</li>)}
      </ul>
      <input value={d.title} maxLength={60} onChange={e => setDraft({ ...d, title: e.target.value })} placeholder="Title for this moment" aria-label="Title" className="field mt-2 py-1.5 text-sm" />
      <input value={d.note} maxLength={140} onChange={e => setDraft({ ...d, note: e.target.value })} placeholder="Context for someone who wasn’t there (optional)" aria-label="Note" className="field mt-1.5 py-1.5 text-sm" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={addDraft} className="rounded-full bg-gold px-4 py-2 text-sm font-extrabold text-plum">{d.editId ? "Save corrected exchange" : "Add as a favourite"}</button>
        <button type="button" onClick={() => setDraft(null)} className="rounded-full bg-cream/10 px-4 py-2 text-sm font-bold">Cancel</button>
      </div>
    </div>
  )

  return (
    <div className="mt-3 space-y-2">
      <p className="text-xs opacity-70">These are real texts, word for word. Untick anything too private, <Star size={12} className="inline" /> pin a favourite to show it first, or swap a weak pick for the next-best one.</p>
      {recap.highlights.map(h => {
        const off = dropped.has(h.id)
        const own = h.kind === "pick" || h.pinned
        return (
          <div key={h.id} className={`rounded-2xl bg-cream/5 p-3 ${off ? "opacity-45" : ""}`}>
            <div className="flex gap-3">
              <input type="checkbox" checked={!off} onChange={() => toggle(h.id)} aria-label={`Include “${h.title}”`} className="mt-1 size-4 shrink-0 accent-coral" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{h.pinned && <Star size={13} className="mr-1 inline fill-gold text-gold" />}{h.title} <span className="font-normal opacity-60">· {shortDate(h.date)}</span></p>
                {h.note && <p className="mt-1 text-xs opacity-75">{h.note}</p>}
                <ul className="mt-1 space-y-0.5 text-[13px] leading-snug">
                  {h.lines.map((l, i) => <li key={i} className={`break-words ${l.key ? "text-gold" : "opacity-75"}`}><b>{names[l.who]}:</b> {l.text}</li>)}
                </ul>
                {own && (
                  <div className="mt-2 grid gap-1.5">
                    <input value={h.title} maxLength={60} onChange={e => patch(h.id, { title: e.target.value })} aria-label="Title for this moment" className="field py-1.5 text-sm" />
                    <input value={h.note} maxLength={140} onChange={e => patch(h.id, { note: e.target.value })} placeholder="Why it’s funny, for anyone who wasn’t there (optional)" aria-label="Note for this moment" className="field py-1.5 text-sm" />
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => patch(h.id, { pinned: !h.pinned })} aria-pressed={!!h.pinned} className={`chip ${h.pinned ? "on" : ""}`}><Star size={13} /> {h.pinned ? "Pinned" : "Pin"}</button>
                  {h.kind !== "pick" && <button type="button" onClick={() => swap(h)} disabled={!pool.length} className="chip disabled:opacity-40"><Shuffle size={13} /> Swap</button>}
                  <button type="button" onClick={() => wrongContext(h)} className="chip"><Pencil size={13} /> Wrong context</button>
                </div>
                {draft?.editId === h.id && editor(draft)}
              </div>
            </div>
          </div>
        )
      })}

      {/* A moment the rules can't know about */}
      <div className="rounded-2xl border border-dashed border-cream/25 p-3">
        <p className="text-sm font-bold"><Plus size={14} className="mr-1 inline" />Add a moment you remember</p>
        <p className="mt-0.5 text-xs opacity-65">Search a word from it. The search happens on this device.</p>
        <form onSubmit={search} className="mt-2 flex gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. rich kid" aria-label="Search the chat" className="field py-2" />
          <button type="submit" className="chip shrink-0"><Search size={14} /> Find</button>
        </form>
        {found && (!draft || draft.editId) && (
          found.length ? (
            <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
              {found.map(f => (
                <li key={f.i}><button type="button" onClick={() => excerpt(f.i)} className="w-full rounded-xl px-2 py-1.5 text-left text-[13px] hover:bg-cream/10">
                  <span className="opacity-60">{shortDate(f.day)} · {names[f.who]}:</span> {f.text}
                </button></li>
              ))}
            </ul>
          ) : <p className="mt-2 text-xs opacity-70">No texts with that in the selected dates.</p>
        )}
        {draft && !draft.editId && editor(draft)}
      </div>

      {running.length > 0 && <>
        <p className="pt-2 text-xs font-bold uppercase tracking-wider opacity-70">Recurring patterns (the first three ticked are shown)</p>
        {running.map(r => (
          <label key={r.id} className={`flex cursor-pointer gap-3 rounded-2xl bg-cream/5 p-3 text-sm ${dropped.has(r.id) ? "opacity-45" : ""}`}>
            <input type="checkbox" checked={!dropped.has(r.id)} onChange={() => toggle(r.id)} className="mt-0.5 size-4 accent-coral" />
            <span><b>“{r.text}”{r.reply && ` → “${r.reply}”`}</b> · {r.days} days{r.label && <span className="opacity-70"> · {r.label}</span>}{r.note && <span className="block text-xs opacity-70">{r.note}</span>}</span>
          </label>
        ))}
      </>}
    </div>
  )
}
