"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import type { MergeConflict, MergedMessage, MergeSummary, Resolution } from "@/lib/reconcile"
import type { DateOrder } from "@/lib/whatsapp"
import { fmt, shortDate, clock } from "@/lib/story"

type Mapping = { names: string[]; options: { mapping: string[]; matches: number; offset: number; ambiguousOffset: boolean }[]; ambiguous: boolean; order?: DateOrder }
type Review = { summary: MergeSummary; conflicts: MergeConflict[]; examples: MergedMessage[]; found: number }
type Choice = { id: string; label: string; source: string; count: number }

export default function MergeChat({ worker, disabled, onPending, onAccepted, onRemove }: {
  worker: RefObject<Worker | null>
  disabled: boolean
  onPending: () => void
  onAccepted: (range: [string, string]) => void
  onRemove: () => void
}) {
  const [file, setFile] = useState("")
  const [mapping, setMapping] = useState<Mapping>()
  const [choices, setChoices] = useState<Choice[]>([])
  const [option, setOption] = useState(0)
  const [adjust, setAdjust] = useState(false)
  const [review, setReview] = useState<Review>()
  const [decisions, setDecisions] = useState<Record<string, Resolution>>({})
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [accepted, setAccepted] = useState<MergeSummary>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const upload = useRef(0)
  const acceptedCallback = useRef(onAccepted)
  acceptedCallback.current = onAccepted

  useEffect(() => {
    const w = worker.current
    const listen = ({ data }: MessageEvent) => {
      if (!String(data.type).startsWith("merge-")) return
      setBusy(false)
      if (data.type === "merge-error") { setError(data.error); return }
      setError("")
      if (data.type === "merge-choose") setChoices(data.conversations)
      if (data.type === "merge-mapping") {
        const m = data as Mapping
        const best = m.options[1].matches > m.options[0].matches ? 1 : 0
        setMapping(m); setChoices([]); setOption(best); setAdjust(!m.options[best].ambiguousOffset)
      }
      if (data.type === "merge-review") setReview(data)
      if (data.type === "merge-accepted") { setAccepted(data.summary); setPage(0); acceptedCallback.current(data.range) }
    }
    w?.addEventListener("message", listen)
    return () => { upload.current++; w?.removeEventListener("message", listen) }
  }, [worker])

  const post = (type: string, payload = {}) => {
    setBusy(true); setError("")
    worker.current?.postMessage({ type, ...payload })
  }
  const reset = () => {
    setMapping(undefined); setChoices([]); setReview(undefined); setDecisions({}); setPage(0); setSearch(""); setQuery(""); setAccepted(undefined); setError("")
  }
  const load = async (selected: File) => {
    const request = ++upload.current
    onPending(); reset(); setFile(selected.name); setBusy(true)
    try {
      const buffer = await selected.arrayBuffer()
      if (request === upload.current) worker.current?.postMessage({ type: "merge-load", name: selected.name, buffer }, [buffer])
    } catch {
      if (request === upload.current) { setBusy(false); setError("Couldn’t read the second export.") }
    }
  }
  const chosen = mapping?.options[option]
  const canShift = !!chosen && chosen.matches >= 2 && !chosen.ambiguousOffset && chosen.offset !== 0
  const confirmed = Object.keys(decisions).length
  const summary = accepted ?? review?.summary
  const names = mapping?.names ?? []
  const pages = Math.ceil(Math.max(review?.found ?? 0, accepted ? 0 : summary?.conflicts ?? 0) / 20)
  const showPage = (n: number) => { setPage(n); post("merge-review", { page: n, query }) }

  return (
    <fieldset disabled={disabled} className="mt-5 min-w-0 rounded-2xl bg-cream/5 p-4 text-sm">
      <h3 className="font-extrabold">Your chat, from both sides</h3>
      <p className="mt-1 opacity-75">Optional. Add the other person’s export of the same chat to recover texts that appear in only one copy.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="chip cursor-pointer">
          {file || "Add second export"}
          <input type="file" accept=".zip,.txt,.json,.csv,.xml" aria-label="Second chat export" className="sr-only" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = "" }} />
        </label>
        {file && <button type="button" className="chip" disabled={busy} onClick={() => {
          upload.current++; onRemove(); reset(); setFile(""); worker.current?.postMessage({ type: "merge-remove" })
        }}>Use first export only</button>}
      </div>
      {!!choices.length && <label className="mt-3 block">
        Choose the matching chat
        <select className="field mt-1" defaultValue="" disabled={busy} onChange={e => post("merge-pick", { id: e.target.value })}>
          <option value="" disabled>Select a chat</option>
          {choices.map(c => <option key={c.id} value={c.id}>{c.label} · {fmt(c.count)} texts</option>)}
        </select>
      </label>}
      {mapping && !accepted && <>
        {mapping.ambiguous && <label className="mt-3 block">
          Dates in the second export
          <select className="field mt-1" value={mapping.order} disabled={busy} onChange={e => { setReview(undefined); setDecisions({}); post("merge-pick", { order: e.target.value }) }}>
            <option value="dmy">Day/month</option><option value="mdy">Month/day</option>
          </select>
        </label>}
        <label className="mt-3 block">
          Confirm who is who
          <select className="field mt-1" value={option} disabled={busy} onChange={e => {
            setOption(+e.target.value); setReview(undefined); setDecisions({}); setPage(0); setAdjust(true)
          }}>
            {mapping.options.map((o, i) => <option key={i} value={i}>{names.map((name, j) => name + " = " + o.mapping[j]).join(" · ")}</option>)}
          </select>
        </label>
        {chosen && <p className="mt-2 opacity-75">{fmt(chosen.matches)} distinctive texts agree on sender and clock for this mapping.</p>}
        {chosen?.ambiguousOffset && <p className="mt-2 text-gold">Matching texts disagree about the time difference. Check both date formats and review the timestamps.</p>}
        {canShift && <label className="mt-2 flex items-start gap-2">
          <input type="checkbox" className="mt-1 accent-coral" checked={adjust} disabled={busy} onChange={e => { setAdjust(e.target.checked); setReview(undefined); setDecisions({}); setPage(0) }} />
          Shift the second export by {chosen.offset > 0 ? "+" : "−"}{Math.abs(chosen.offset / 60_000)} minutes to match the first
        </label>}
        {!review && <button type="button" className="chip mt-3" disabled={busy} onClick={() => {
          setPage(0); post("merge-compare", { mapping: option, offset: canShift && adjust ? chosen.offset : 0 })
        }}>Compare and review</button>}
      </>}
      {summary && <div className="mt-4 space-y-2">
        <p className="font-bold">{accepted ? "Merged conversation ready" : "Review the merged conversation"}</p>
        <p>{fmt(summary.first)} texts in the first export · {fmt(summary.second)} in the second</p>
        <p>{fmt(summary.duplicates)} duplicates removed · {fmt(summary.recovered)} texts recovered from the second export · {fmt(summary.total)} combined texts</p>
        <p>{fmt(summary.conflicts)} possible conflicts{!accepted && !!summary.conflicts ? " · " + fmt(confirmed) + " reviewed" : ""}</p>
      </div>}
      {review && <>
        {!accepted && review.conflicts.map(c => <fieldset key={c.id} className="mt-3 space-y-1 rounded-xl bg-cream/5 p-3">
          <legend className="font-semibold">{c.reason === "time" ? "Same text, different timestamps" : "Same sender and minute, different text"}</legend>
          <p className="break-words">First · {shortDate(c.first.origins[0].at)} {clock(c.first.origins[0].at)} · {c.first.text}</p>
          <p className="break-words">Second · {shortDate(c.second.origins[0].at)} {clock(c.second.origins[0].at)} · {c.second.text}</p>
          <select aria-label="Resolve possible conflict" className="field mt-2" value={decisions[c.id] ?? ""} onChange={e => setDecisions(d => ({ ...d, [c.id]: e.target.value as Resolution }))}>
            <option value="" disabled>Choose what to keep</option>
            <option value="both">Keep both messages</option>
            <option value="first">One message · use the first export</option>
            <option value="second">One message · use the second export</option>
          </select>
        </fieldset>)}
        <details className="mt-3 rounded-xl bg-cream/5 p-3">
          <summary className="cursor-pointer font-bold">Browse messages and sources</summary>
          {accepted && <form className="mt-2 flex gap-2" onSubmit={e => {
            e.preventDefault(); setPage(0); setQuery(search); post("merge-review", { page: 0, query: search })
          }}>
            <input type="search" className="field min-w-0" aria-label="Find a message in the merged chat" placeholder="Search quoted text" value={search} onChange={e => setSearch(e.target.value)} />
            <button type="submit" className="chip" disabled={busy}>Find source</button>
          </form>}
          {!review.found && <p className="mt-2 opacity-75">No matching messages.</p>}
          <ol className="mt-2 max-h-72 space-y-2 overflow-y-auto">
            {review.examples.map(m => <li key={m.origins.map(o => o.side + o.record).join("-")} className="break-words">
              <b>{names[m.who]}</b> · {shortDate(m.at)} {clock(m.at)} · {m.origins.map(o => `${o.side === "first" ? "First" : "Second"} record ${fmt(o.record + 1)}`).join(" + ")}
              <p className="opacity-80">{m.text}</p>
            </li>)}
          </ol>
          <p className="mt-2 text-xs opacity-75">{accepted ? "Source labels refer to the two exports." : "Preview before conflict decisions. Source labels refer to the two exports."}</p>
        </details>
        {pages > 1 && <div className="mt-2 flex items-center gap-2">
          <button type="button" className="chip disabled:opacity-40" disabled={busy || page === 0} onClick={() => showPage(page - 1)}>Previous</button>
          <span>Page {page + 1}</span>
          <button type="button" className="chip disabled:opacity-40" disabled={busy || page + 1 >= pages} onClick={() => showPage(page + 1)}>Next</button>
        </div>}
        {!accepted && !!summary?.conflicts && confirmed < summary.conflicts && <button type="button" className="chip mt-3" disabled={busy} onClick={() => post("merge-accept", { resolutions: decisions })}>Use merged chat and keep unresolved messages</button>}
        {!accepted && confirmed === summary?.conflicts && <button type="button" className="chip mt-3" disabled={busy} onClick={() => post("merge-accept", { resolutions: decisions })}>Use merged chat</button>}
      </>}
      {busy && <p role="status" className="mt-2 opacity-75">Comparing on this device…</p>}
      {error && <p role="alert" className="mt-2 text-coral">{error}</p>}
    </fieldset>
  )
}
