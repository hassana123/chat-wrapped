"use client"
// The generator studio, kept short on purpose: add the chat, say what you two
// are and pick a mood, press Create. Everything else is filled in from the
// chat (the two people who text most, their first names, the whole date range,
// colours to match the mood) and can be changed under "Personalize", which
// stays closed unless the maker opens it.
// The chat file is read by a worker in this browser and never uploaded.
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, ChevronDown, Copy, Eye, FileUp, Link2, Lock, RefreshCw, ShieldCheck, Sparkles, Trash2 } from "lucide-react"
import type { AwardItem, Mode, Mood, Recap, Section, Style } from "@/lib/generic"
import type { DateOrder } from "@/lib/whatsapp"
import { seal } from "@/lib/seal"
import { applySlang, type SlangInput } from "@/lib/slang"
import { applyVetting, type VetInput } from "@/lib/vet"
import type { Highlight } from "@/lib/generic"
import { fmt, shortDate } from "@/lib/story"
import { parseSoundtrack } from "../player"
import { MODES, MOODS, RecapDeck, STYLES, defaultClosing } from "../recap"

type Choice = { id: string; label: string; source: string; count: number }
type Loaded = { id: string; source: string; label: string; people: { name: string; count: number }[]; order: DateOrder; ambiguous: boolean; firstDay: string; lastDay: string; records: number }
const SECTIONS: { id: Section; label: string }[] = [
  { id: "numbers", label: "By the numbers" }, { id: "talk", label: "How you talk" }, { id: "highlights", label: "Highlights" },
  { id: "amebo", label: "Amebo (gossip)" },
  { id: "awards", label: "Awards" }, { id: "letter", label: "A letter" },
]
/** Colours that suit each mood, used unless the maker picks a style. */
const MOOD_STYLE: Record<Mood, Style> = { romantic: "lilac", funny: "coral", unhinged: "plum", soft: "mint" }
const firstName = (s: string) => s.replace(/[^\p{L}\p{N}\s'’-]/gu, "").trim().split(/\s+/)[0] || s

export default function Studio() {
  const worker = useRef<Worker | null>(null)
  const fileRef = useRef<File | null>(null)
  const [fileName, setFileName] = useState("")
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [choices, setChoices] = useState<Choice[]>([])
  const [filter, setFilter] = useState("")
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  // The only two questions
  const [mode, setMode] = useState<Mode>("couple")
  const [moods, setMoods] = useState<Mood[]>(["funny"])
  const mood = moods[0]
  const [ai, setAi] = useState(true) // explain slang with AI (sends a small sample, not the chat)
  // Personalize (optional)
  const [personalize, setPersonalize] = useState(false)
  const [pair, setPair] = useState<[string, string]>(["", ""])
  const [names, setNames] = useState<[string, string]>(["", ""])
  const [order, setOrder] = useState<DateOrder>("dmy")
  const [range, setRange] = useState<[string, string]>(["", ""])
  const [styleChoice, setStyleChoice] = useState<Style | null>(null)
  // Amebo is on by default for friends only; it can be switched on for anyone.
  const [sections, setSections] = useState<Section[]>(SECTIONS.map(s => s.id).filter(id => id !== "amebo"))
  useEffect(() => { setSections(x => mode === "friends" ? (x.includes("amebo") ? x : SECTIONS.map(z => z.id).filter(z => z === "amebo" || x.includes(z))) : x.filter(z => z !== "amebo")) }, [mode])
  const [music, setMusic] = useState("")
  const [letter, setLetter] = useState("")
  const [closing, setClosing] = useState("")
  const [custom, setCustom] = useState({ name: "", who: 0 as 0 | 1, line: "" })
  // Result
  const [recap, setRecap] = useState<Recap | null>(null)
  const [dropped, setDropped] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState(false)
  const [pass, setPass] = useState("")
  const [link, setLink] = useState("")
  const [copied, setCopied] = useState(false)

  const style = styleChoice ?? MOOD_STYLE[mood]
  const [aiNote, setAiNote] = useState("")
  /** Moods mix: tap to add or remove; at least one always stays on. */
  const pickMood = (m: Mood) => setMoods(cur => cur.includes(m) ? (cur.length > 1 ? cur.filter(x => x !== m) : cur) : [...cur, m])
  const soundtrack = parseSoundtrack(music)

  useEffect(() => {
    const w = new Worker(new URL("../../lib/gen-worker.ts", import.meta.url), { type: "module" })
    worker.current = w
    w.onmessage = (e: MessageEvent) => {
      const d = e.data
      setBusy("")
      if (d.type === "error") { setError(d.error); return }
      setError("")
      if (d.type === "choose") { setChoices(d.conversations); setLoaded(null); setRecap(null); return }
      if (d.type === "loaded") {
        setLoaded(d); setChoices([])
        const [a, b] = d.people
        setPair([a.name, b.name]); setNames([firstName(a.name), firstName(b.name)])
        setOrder(d.order); setRange([d.firstDay, d.lastDay]); setRecap(null); setLink("")
      } else if (d.type === "built") {
        setDropped(new Set()); setLink(""); setAiNote("")
        if (!aiRef.current) { setRecap(d.recap); return }
        setRecap(d.recap)
        explain(d.recap, d.slangInput, d.spare, d.vet)
      }
    }
    w.onerror = () => { setBusy(""); setError("This browser couldn’t read the file.") }
    return () => w.terminate()
  }, [])

  const aiRef = useRef(ai)
  aiRef.current = ai
  /** Sends only the slang candidates to the server's AI route, then keeps the answers that check out. */
  /** Two small AI checks at once: what the slang means, and which excerpts make sense. Each can fail alone. */
  const explain = async (built: Recap, input: SlangInput, spare: Highlight[], vet: VetInput) => {
    setBusy("Asking AI about your slang and best moments…")
    const post = async (body: unknown) => {
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const answer = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(answer?.error)
      return answer
    }
    const [slangRes, vetRes] = await Promise.allSettled([post(input), vet.excerpts.length ? post(vet) : Promise.resolve(null)])
    let next: Recap = { ...built, ai: true }
    const notes: string[] = []
    if (vetRes.status === "fulfilled" && vetRes.value) next = applyVetting(next, spare, vet, vetRes.value)
    if (slangRes.status === "fulfilled") {
      const { slang, patterns } = applySlang(input, slangRes.value)
      next = { ...next, slang, patterns }
      if (!slang.length) notes.push("The AI didn’t find any slang, so your most-used words are shown instead.")
    } else {
      const m = slangRes.reason instanceof Error && slangRes.reason.message ? ` (${slangRes.reason.message.replace(/\.$/, "")})` : ""
      notes.push(`Couldn’t explain your slang right now${m}. Your most-used words are shown instead.`)
    }
    setRecap(next); setAiNote(notes.join(" ")); setBusy("")
  }

  const load = async (file: File, ord?: DateOrder) => {
    fileRef.current = file
    setFileName(file.name); setBusy("Reading the chat on this device…"); setError("")
    const buffer = await file.arrayBuffer()
    worker.current?.postMessage({ type: "load", name: file.name, buffer, order: ord }, [buffer])
  }

  const shown = names.map((n, i) => n.trim() || firstName(pair[i])) as [string, string]
  const closingText = closing.trim() || defaultClosing(mode, shown)
  const build = () => {
    if (!loaded || pair[0] === pair[1]) return
    setBusy("Counting every text…")
    worker.current?.postMessage({ type: "build", options: {
      names_in_file: pair, names: shown, mode, mood, moods, style, sections, range,
      title: MODES.find(m => m.id === mode)!.wrapped,
      playlist: soundtrack?.playlist, song: soundtrack?.song,
      letter: letter.trim() || undefined, closing: closingText,
    } })
  }

  // The final Wrapped: the maker's review choices applied on top of the built recap.
  const final = useMemo<Recap | null>(() => {
    if (!recap) return null
    const awards: AwardItem[] = recap.awards.filter(a => !dropped.has(a.id))
    if (custom.name.trim()) awards.push({ id: "custom", name: custom.name.trim(), who: custom.who, line: custom.line.trim() || "No further questions.", custom: true })
    return { ...recap, highlights: recap.highlights.filter(h => !dropped.has(h.id)), awards }
  }, [recap, dropped, custom])

  const stale = !!recap && (recap.mode !== mode || (recap.moods ?? [recap.mood]).join() !== moods.join() || !!recap.ai !== ai || recap.style !== style || recap.sections.join() !== sections.join()
    || recap.names.join() !== shown.join() || recap.range.join() !== range.join()
    || (recap.playlist ?? "") !== (soundtrack?.playlist ?? "") || (recap.song ?? "") !== (soundtrack?.song ?? "")
    || (recap.letter ?? "") !== letter.trim() || recap.closing !== closingText)

  const makeLink = async () => {
    if (!final) return
    setBusy("Encrypting…")
    const frag = await seal(final, pass.trim() || undefined)
    setBusy("")
    setLink(`${location.origin}/w#${frag}`)
  }
  const forget = () => {
    worker.current?.postMessage({ type: "forget" })
    setLoaded(null); setChoices([]); setRecap(null); setFileName(""); setLink(""); fileRef.current = null
  }
  const toggle = (id: string) => { setLink(""); setDropped(d => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n }) }

  return (
    <div className="min-h-dvh bg-plum text-cream">
      <div className="mx-auto max-w-[620px] px-5 pb-24 pt-10">
        <p className="kicker text-gold">Wrapped Studio</p>
        <h1 className="display mt-2 text-[clamp(2.4rem,10vw,4rem)] leading-[1.02]">Turn your chat into a <span className="text-coral">Wrapped</span>.</h1>
        <p className="mt-4 flex gap-2 text-[15px] leading-relaxed opacity-85"><ShieldCheck className="mt-0.5 shrink-0 text-mint" size={18} />
          Your chat is read on your device and never saved anywhere. {ai ? "For the AI check, a small sample (your most-used words, a few example messages and the short excerpts picked for your Wrapped, not the whole chat) is sent to an AI service, which doesn’t keep it." : "Nothing is sent anywhere."}</p>

        {/* 1. The chat */}
        <Step n={1} title="Add your chat">
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-cream/25 px-4 py-8 text-center hover:border-gold/70"
            onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f) }}>
            <FileUp size={28} className="text-gold" />
            <span className="font-bold">{fileName || "Choose your chat export"}</span>
            <span className="text-xs opacity-60">WhatsApp, Instagram, Messenger, Telegram, Discord, Snapchat, LINE or SMS · .zip, .txt, .json, .csv or .xml</span>
            <input type="file" accept=".txt,.zip,.json,.csv,.xml,text/plain,application/zip,application/json,text/csv,text/xml" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) load(f) }} />
          </label>
          {!loaded && !choices.length && <ExportHelp />}
          {choices.length > 0 && (
            <div className="mt-4 rounded-2xl bg-cream/5 p-3">
              <p className="text-sm font-bold">This export has {choices.length} chats. Which one?</p>
              {choices.length > 8 && <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Search by name" aria-label="Search chats" className="field mt-2" />}
              <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                {choices.filter(c => c.label.toLowerCase().includes(filter.trim().toLowerCase())).map(c => (
                  <button key={c.id} type="button" onClick={() => { setBusy("Reading the chat…"); worker.current?.postMessage({ type: "pick", id: c.id }) }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-cream/10">
                    <span className="truncate font-semibold">{c.label}</span><span className="num shrink-0 text-xs opacity-60">{fmt(c.count)} texts</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {loaded && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="opacity-80">{loaded.source} · {shown[0]} & {shown[1]} · {shortDate(range[0])} – {shortDate(range[1])}</span>
              <button type="button" onClick={forget} className="inline-flex items-center gap-1 rounded-full bg-cream/10 px-3 py-1.5 text-xs font-bold"><Trash2 size={13} /> Remove</button>
            </div>
          )}
        </Step>

        {loaded && <>
          {/* 2. The only two questions */}
          <Step n={2} title="What are you two?">
            <div className="grid grid-cols-2 gap-2">
              {MODES.map(m => <Card key={m.id} on={mode === m.id} onClick={() => setMode(m.id)} title={m.label} sub={m.blurb} />)}
            </div>
            <Lbl>Mood · pick one or mix several</Lbl>
            <div className="grid grid-cols-2 gap-2">
              {MOODS.map(m => <Card key={m.id} on={moods.includes(m.id)} onClick={() => pickMood(m.id)} title={`${m.emoji} ${m.label}`} sub={m.blurb} />)}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" checked={ai} onChange={e => setAi(e.target.checked)} className="mt-0.5 size-4 accent-coral" />
              <span><b>Use AI to explain our slang and check the highlights</b><span className="block text-xs opacity-65">Sends your most-used words, a few example messages and the short excerpts picked for your Wrapped (not the whole chat) to an AI service (Groq). Nothing is kept.</span></span>
            </label>

            <button type="button" onClick={build} disabled={!!busy || pair[0] === pair[1]}
              className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full bg-coral px-6 py-4 text-lg font-extrabold text-plum disabled:opacity-50">
              {recap && stale ? <><RefreshCw size={18} /> Update my Wrapped</> : <><Sparkles size={18} /> Create my Wrapped</>}
            </button>

            {/* Personalize: optional, closed by default */}
            <button type="button" onClick={() => setPersonalize(p => !p)} aria-expanded={personalize}
              className="mx-auto mt-4 flex items-center gap-1.5 text-sm font-bold opacity-75 hover:opacity-100">
              Personalize (optional) <ChevronDown size={16} className={`transition ${personalize ? "rotate-180" : ""}`} />
            </button>
            {personalize && (
              <div className="mt-3 rounded-3xl bg-cream/5 p-4">
                <p className="text-sm opacity-70">Everything here is already filled in from your chat. Change only what you want.</p>

                <Lbl>Names</Lbl>
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1].map(i => (
                    <div key={i} className="space-y-1.5">
                      {loaded.people.length > 2 && (
                        <select value={pair[i]} aria-label={`Person ${i + 1} in the chat`} onChange={e => { const p = [...pair] as [string, string]; p[i] = e.target.value; setPair(p); const n = [...names] as [string, string]; n[i] = firstName(e.target.value); setNames(n) }} className="field">
                          {loaded.people.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
                        </select>
                      )}
                      <input value={names[i]} maxLength={24} aria-label={`Name ${i + 1}`} onChange={e => { const n = [...names] as [string, string]; n[i] = e.target.value; setNames(n) }} className="field" />
                    </div>
                  ))}
                </div>
                {pair[0] === pair[1] && <p className="mt-2 text-sm text-coral">Pick two different people.</p>}

                <Lbl>Dates</Lbl>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" aria-label="From" value={range[0]} min={loaded.firstDay} max={range[1]} onChange={e => setRange([e.target.value || loaded.firstDay, range[1]])} className="field" />
                  <input type="date" aria-label="To" value={range[1]} min={range[0]} max={loaded.lastDay} onChange={e => setRange([range[0], e.target.value || loaded.lastDay])} className="field" />
                </div>
                {loaded.ambiguous && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="opacity-70">Dates in the file are</span>
                    {(["dmy", "mdy"] as DateOrder[]).map(o => (
                      <button key={o} type="button" onClick={() => { setOrder(o); setBusy("Re-reading the dates…"); worker.current?.postMessage({ type: "pick", id: loaded.id, order: o }) }} className={`chip ${order === o ? "on" : ""}`}>{o === "dmy" ? "day/month" : "month/day"}</button>
                    ))}
                  </div>
                )}

                <Lbl>Colours</Lbl>
                <div className="flex flex-wrap gap-2">
                  {STYLES.map(s => (
                    <button key={s.id} type="button" onClick={() => setStyleChoice(s.id)} aria-pressed={style === s.id} className={`chip ${style === s.id ? "on" : ""}`}>
                      <span className="flex">{s.swatch.map(c => <span key={c} className="-ml-1 size-4 rounded-full ring-2 ring-plum first:ml-0" style={{ background: c }} />)}</span>{s.label}
                    </button>
                  ))}
                </div>

                <Lbl>Include</Lbl>
                <div className="flex flex-wrap gap-2">
                  {SECTIONS.map(s => (
                    <button key={s.id} type="button" aria-pressed={sections.includes(s.id)} onClick={() => setSections(x => x.includes(s.id) ? x.filter(y => y !== s.id) : SECTIONS.map(z => z.id).filter(z => z === s.id || x.includes(z)))} className={`chip ${sections.includes(s.id) ? "on" : ""}`}>
                      {sections.includes(s.id) && <Check size={14} />}{s.label}
                    </button>
                  ))}
                </div>

                <Lbl>Soundtrack: a YouTube or YouTube Music link to a song or a playlist</Lbl>
                <input value={music} onChange={e => setMusic(e.target.value)} placeholder="Paste a song or playlist link" className="field" />
                {music.trim() && (soundtrack
                  ? <p className="mt-1 text-xs text-mint">{soundtrack.playlist ? "Playlist: each song plays for a minute." : "One song, on repeat."}</p>
                  : <p className="mt-1 text-xs text-coral">That doesn’t look like a YouTube song or playlist link.</p>)}

                <Lbl>Your own award</Lbl>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <input value={custom.name} maxLength={48} onChange={e => { setCustom({ ...custom, name: e.target.value }); setLink("") }} placeholder="e.g. The Certified Unfunny Comedian" className="field" />
                  <select value={custom.who} aria-label="Award goes to" onChange={e => { setCustom({ ...custom, who: +e.target.value as 0 | 1 }); setLink("") }} className="field">
                    <option value={0}>to {shown[0]}</option><option value={1}>to {shown[1]}</option>
                  </select>
                </div>
                {custom.name && <input value={custom.line} maxLength={160} onChange={e => { setCustom({ ...custom, line: e.target.value }); setLink("") }} placeholder="Why they won" className="field mt-2" />}

                {sections.includes("letter") && <>
                  <Lbl>A letter, in your own words</Lbl>
                  <textarea value={letter} onChange={e => setLetter(e.target.value)} rows={4} maxLength={4000} placeholder={`Dear ${shown[1]},`} className="field resize-y" />
                </>}

                <Lbl>Last line</Lbl>
                <input value={closing} maxLength={200} onChange={e => setClosing(e.target.value)} placeholder={defaultClosing(mode, shown)} className="field" />
              </div>
            )}
          </Step>
        </>}

        {busy && <p role="status" className="mt-4 text-center text-sm text-gold">{busy}</p>}
        {aiNote && <p role="status" className="mt-4 rounded-2xl bg-gold/10 px-4 py-3 text-sm text-gold">{aiNote}</p>}
        {error && <p role="alert" className="mt-4 rounded-2xl bg-coral/15 px-4 py-3 text-sm text-coral">{error}</p>}

        {/* 3. Ready */}
        {recap && final && (
          <Step n={3} title="Your Wrapped is ready">
            {stale && <p className="mb-3 rounded-xl bg-gold/15 px-3 py-2 text-sm text-gold">You changed something. Tap “Update my Wrapped” to apply it.</p>}
            <p className="text-sm opacity-80">{fmt(recap.stats.texts)} {recap.stats.texts === 1 ? "text" : "texts"}, {final.highlights.length} {final.highlights.length === 1 ? "highlight" : "highlights"} and {final.awards.length} {final.awards.length === 1 ? "award" : "awards"}.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setPreview(true)} className="inline-flex items-center justify-center gap-2 rounded-full bg-cream px-4 py-3.5 font-extrabold text-plum"><Eye size={18} /> Preview</button>
              <button type="button" onClick={makeLink} disabled={!!busy || stale} className="inline-flex items-center justify-center gap-2 rounded-full bg-gold px-4 py-3.5 font-extrabold text-plum disabled:opacity-50"><Link2 size={18} /> Get link</button>
            </div>

            {link && (
              <div className="mt-4 rounded-2xl bg-cream/5 p-3">
                <p className="break-all font-mono text-[11px] leading-snug opacity-75">{link.length > 160 ? link.slice(0, 160) + "…" : link}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800) }} className="inline-flex items-center gap-1.5 rounded-full bg-cream px-4 py-2 text-sm font-extrabold text-plum">{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy link"}</button>
                  <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-4 py-2 text-sm font-bold">Open it</a>
                </div>
                <p className="mt-3 text-xs leading-relaxed opacity-65">Private: nothing is stored anywhere. The Wrapped is encrypted inside this link, so share it only with who it’s for.</p>
              </div>
            )}

            {/* Optional extras, closed by default */}
            <details className="mt-4 rounded-2xl bg-cream/5 px-4 py-3">
              <summary className="cursor-pointer text-sm font-bold">Check the highlights before sharing ({final.highlights.length})</summary>
              <p className="mt-2 text-xs opacity-70">These are real texts, word for word. Untick anything too private.</p>
              <div className="mt-3 space-y-2">
                {recap.highlights.map(h => (
                  <label key={h.id} className={`flex cursor-pointer gap-3 rounded-2xl bg-cream/5 p-3 ${dropped.has(h.id) ? "opacity-45" : ""}`}>
                    <input type="checkbox" checked={!dropped.has(h.id)} onChange={() => toggle(h.id)} className="mt-1 size-4 accent-coral" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{h.title} <span className="font-normal opacity-60">· {shortDate(h.date)}</span></p>
                      <ul className="mt-1 space-y-0.5 text-[13px] leading-snug">
                        {h.lines.map((l, i) => <li key={i} className={`break-words ${l.key ? "text-gold" : "opacity-75"}`}><b>{recap.names[l.who]}:</b> {l.text}</li>)}
                      </ul>
                    </div>
                  </label>
                ))}
                {recap.awards.map(a => (
                  <label key={a.id} className={`flex cursor-pointer gap-3 rounded-2xl bg-cream/5 p-3 text-sm ${dropped.has(a.id) ? "opacity-45" : ""}`}>
                    <input type="checkbox" checked={!dropped.has(a.id)} onChange={() => toggle(a.id)} className="mt-0.5 size-4 accent-coral" />
                    <span><b>{a.name}</b> → {recap.names[a.who]}<br /><span className="opacity-70">{a.line}</span></span>
                  </label>
                ))}
              </div>
            </details>
            <details className="mt-2 rounded-2xl bg-cream/5 px-4 py-3">
              <summary className="cursor-pointer text-sm font-bold">Add a passcode</summary>
              <p className="mt-2 text-xs opacity-70">Then the link only opens with this passcode.</p>
              <div className="relative mt-2"><Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" /><input value={pass} onChange={e => { setPass(e.target.value); setLink("") }} type="text" autoComplete="off" placeholder="e.g. a word only they know" className="field pl-9" /></div>
            </details>
          </Step>
        )}
      </div>
      {preview && final && <RecapDeck recap={final} onExit={() => setPreview(false)} />}
    </div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="flex items-center gap-3 text-xl font-extrabold"><span className="grid size-8 place-items-center rounded-full bg-cream text-sm text-plum">{n}</span>{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}
const Lbl = ({ children }: { children: React.ReactNode }) => <p className="mb-1.5 mt-5 text-xs font-bold uppercase tracking-wider opacity-70">{children}</p>
function Card({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`rounded-2xl px-3 py-3 text-left transition ${on ? "bg-cream text-plum" : "bg-cream/5 hover:bg-cream/10"}`}>
      <span className="block font-extrabold">{title}</span><span className="block text-xs leading-snug opacity-70">{sub}</span>
    </button>
  )
}

/** Short, collapsible how-to for each app, so the page itself stays simple. */
function ExportHelp() {
  const steps: [string, string][] = [
    ["WhatsApp", "Open the chat → tap the name (or ⋮) → Export chat → Without media. Share the .zip here."],
    ["Instagram", "Settings → Accounts Center → Your information and permissions → Download your information → Messages, format JSON. Add the .zip here and pick the chat."],
    ["Messenger / Facebook", "Accounts Center → Download your information → Messages, format JSON. Add the .zip and pick the chat."],
    ["Telegram", "Telegram Desktop → open the chat → ⋮ → Export chat history → format “Machine-readable JSON”. Add result.json."],
    ["Discord", "Use DiscordChatExporter and save the DM as JSON or CSV."],
    ["Snapchat", "Settings → My Data → include Chat History, format JSON. Add the .zip and pick the friend."],
    ["LINE", "Open the chat → ≡ → Settings → Export chat history. Add the .txt."],
    ["SMS / iMessage", "Android: “SMS Backup & Restore” (.xml). iPhone: a Mac/PC export tool that saves CSV with date, sender and message columns."],
  ]
  return (
    <details className="mt-3 rounded-2xl bg-cream/5 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-bold">How do I export my chat?</summary>
      <dl className="mt-3 space-y-2.5">
        {steps.map(([app, how]) => <div key={app}><dt className="font-bold">{app}</dt><dd className="opacity-75">{how}</dd></div>)}
      </dl>
    </details>
  )
}
