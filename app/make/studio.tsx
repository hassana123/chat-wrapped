"use client"
import MergeChat from "./merge-chat"
import StudioSelect from "./studio-select"
// The generator studio, kept short on purpose: add the chat, say what you two
// are and pick a mood, press Create. Everything else is filled in from the
// chat (the two people who text most, their first names, the whole date range,
// colours to match the mood) and can be changed under "Personalize", which
// stays closed unless the maker opens it.
// The chat file is read by a worker in this browser and never uploaded.
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, ChevronDown, Copy, Eye, FileUp, Link2, Lock, PartyPopper, RefreshCw, ShieldCheck, Sparkles, Trash2, X } from "lucide-react"
import { MOOD_STYLE, type AwardItem, type Mode, type Mood, type Recap, type Section, type Style } from "@/lib/generic"
import { MOOD_IDS, pickValid, reviewedRelationship } from "@/lib/decide"
import type { DateOrder } from "@/lib/whatsapp"
import { sealShort } from "@/lib/seal"
import { applySlang, fallbackSlang, type SlangInput } from "@/lib/slang"
import { applyVetting, swapPool, verdicts, type VetInput } from "@/lib/vet"
import { applyThreads, applyTopics, topicInput } from "@/lib/topics"
import Busy from "./busy"
import StoryEditor from "./story-editor"
import type { Highlight } from "@/lib/generic"
import { fmt, shortDate } from "@/lib/story"
import { parseSoundtrack } from "../player"
import { MODES, MOODS, RecapDeck, STYLES, defaultClosing, wrappedTitle } from "../recap"

type Choice = { id: string; label: string; source: string; count: number }
type Quality = { texts: number; media: number; notices: number; other: number; gap: { days: number; from: string }; sameAs: [string, string][]; language?: string }
type Loaded = { quality?: Quality; id: string; source: string; label: string; people: { name: string; count: number }[]; order: DateOrder; ambiguous: boolean; firstDay: string; lastDay: string; records: number }
/** only: a section that suits just group chats, or just two people. */
const SECTIONS: { id: Section; label: string; only?: "group" | "pair" }[] = [
  { id: "numbers", label: "By the numbers" }, { id: "talk", label: "How you talk" }, { id: "topics", label: "What you talked about" },
  { id: "threads", label: "Biggest conversations", only: "group" }, { id: "dynamics", label: "Group dynamics", only: "group" },
  { id: "highlights", label: "Highlights", only: "pair" },
  { id: "running", label: "Recurring patterns", only: "pair" },
  { id: "amebo", label: "Gist" },
  { id: "awards", label: "Awards" }, { id: "letter", label: "A letter" },
]
const firstName = (s: string) => s.replace(/[^\p{L}\p{N}\s'’-]/gu, "").trim().split(/\s+/)[0] || s

export default function Studio() {
  const worker = useRef<Worker | null>(null)
  const analysisRequest = useRef<AbortController | null>(null)
  const fileRef = useRef<File | null>(null)
  const [fileName, setFileName] = useState("")
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [choices, setChoices] = useState<Choice[]>([])
  const [filter, setFilter] = useState("")
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  // Optional tags to include with automatic selections.
  const [modeSel, setModeSel] = useState<Mode[]>([])
  const [moodSel, setMoodSel] = useState<Mood[]>([])
  const [tagEdits, setTagEdits] = useState<{ modes?: Mode[]; moods?: Mood[] }>({})
  const [builtTags, setBuiltTags] = useState<{ modes: Mode[]; moods: Mood[] }>({ modes: [], moods: [] })
  // Personalize (optional)
  const [personalize, setPersonalize] = useState(false)
  // Who's in it (names as in the file) and what to call them.
  const [included, setIncluded] = useState<string[]>([])
  const [groupTitle, setGroupTitle] = useState("")
  const [order, setOrder] = useState<DateOrder>("dmy")
  const [range, setRange] = useState<[string, string]>(["", ""])
  const [mergeRange, setMergeRange] = useState<[string, string]>()
  const [mergePending, setMergePending] = useState(false)
  const [uploadVersion, setUploadVersion] = useState(0)
  const beforeMerge = useRef<[string, string] | undefined>(undefined)
  const [styleChoice, setStyleChoice] = useState<Style | null>(null)
  // Gist appears for any relationship, but only when the chat actually has gist patterns.
  const [sections, setSections] = useState<Section[]>(SECTIONS.map(s => s.id))
  const [music, setMusic] = useState("")
  const [wantMusic, setWantMusic] = useState(false)
  /** "" before a chat is added; "reading" while AI checks; "ai" / "rules" once the tags are ticked automatically. */
  const [tagsFrom, setTagsFrom] = useState<"" | "reading" | "ai" | "rules">("")
  const tagsLock = useRef(false)
  const loadToken = useRef(0)
  const musicRef = useRef<HTMLInputElement | null>(null)
  const [letter, setLetter] = useState("")
  const [closing, setClosing] = useState("")
  const [custom, setCustom] = useState({ name: "", who: 0, line: "" })
  // Result
  const [recap, setRecap] = useState<Recap | null>(null)
  const [dropped, setDropped] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState(false)
  const [pass, setPass] = useState("")
  const [link, setLink] = useState("")
  const [copied, setCopied] = useState(false)

  const [aiNote, setAiNote] = useState("")
  const toggleIn = <T,>(x: T) => (cur: T[]) => (cur.includes(x) ? cur.filter(y => y !== x) : [...cur, x])
  const styleRef = useRef(styleChoice)
  styleRef.current = styleChoice
  const soundtrack = parseSoundtrack(music)

  useEffect(() => {
    const w = new Worker(new URL("../../lib/gen-worker.ts", import.meta.url), { type: "module" })
    worker.current = w
    w.onmessage = (e: MessageEvent) => {
      const d = e.data
      if (String(d.type).startsWith("merge-")) return
      setBusy("")
      if (d.type === "error") { setError(d.error); return }
      setError("")
      if (d.type === "suggested") {
        if (d.token !== loadToken.current) return
        // Instant: the rules' guess. Then AI reads a few excerpts and refines it.
        tagsLock.current = true
        setModeSel(d.guess.modes); setMoodSel(d.guess.moods); setTagsFrom("reading")
        const isGroupChat = d.guess.modes.includes("group")
        fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classify: true, names: Array.from({ length: d.people }, (_, i) => String(i)), samples: d.samples, relationshipSamples: d.relationshipSamples }) })
          .then(r => (r.ok ? r.json() : Promise.reject()))
          .then(answer => {
            if (d.token !== loadToken.current) return
            const moods = pickValid<Mood>(answer.moods, MOOD_IDS, 2)
            if (!isGroupChat) setModeSel([reviewedRelationship(answer, d.relationshipSamples ?? [], false)])
            if (moods.length) setMoodSel(moods)
            setTagsFrom("ai")
          })
          .catch(() => { if (d.token === loadToken.current) setTagsFrom("rules") })
        return
      }
      if (d.type === "choose") { setChoices(d.conversations); setLoaded(null); setRecap(null); return }
      if (d.type === "loaded") {
        setTagEdits({})
        setMergeRange(undefined); setMergePending(false); beforeMerge.current = undefined
        setUploadVersion(v => v + 1)
        setLoaded(d); setChoices([])
        // Two people: both. A group: everyone with at least 1% of the texts (up to 12).
        // Everyone who texts is in it: two people, or the whole group.
        setIncluded((d.people as { name: string }[]).map(p => p.name)); setShowReady(false)
        // The group's own name, unless the file only gave a placeholder like "WhatsApp chat".
        setGroupTitle(/^(?:whatsapp|line|telegram|discord|snapchat|sms|instagram|messenger|facebook) chats?$/i.test(d.label) ? "" : d.label)
        setOrder(d.order); setRange([d.firstDay, d.lastDay]); setRecap(null); setLink("")
      } else if (d.type === "built") {
        setDropped(new Set()); setLink(""); setAiNote("")
        explain(d.recap, d.slangInput, d.spare, d.vet)
        return
      }
    }
    w.onerror = () => { setBusy(""); setError("This browser couldn’t read the file.") }
    return () => { analysisRequest.current?.abort(); w.terminate() }
  }, [])

  const [showReady, setShowReady] = useState(false)
  // As soon as a chat is added, tick the tags that fit it. The maker can untick any.
  useEffect(() => {
    if (!loaded || included.length < 2) return
    const token = ++loadToken.current
    tagsLock.current = false
    setTagsFrom("reading"); setModeSel([]); setMoodSel([])
    worker.current?.postMessage({ type: "suggest", names_in_file: included, token })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded?.id])
  // Spare exchanges and the AI's verdicts on them, for "Swap".
  const [swapSrc, setSwapSrc] = useState<{ spare: Highlight[]; seen: ReturnType<typeof verdicts> }>({ spare: [], seen: new Map() })
  const [linkNote, setLinkNote] = useState("")
  /** Sends only the slang candidates to the server's AI route, then keeps the answers that check out. */
  /** Two small AI checks at once: what the slang means, and which excerpts make sense. Each can fail alone. */
  const explain = async (built: Recap, input: SlangInput, spare: Highlight[], vet: VetInput) => {
    analysisRequest.current?.abort()
    const request = new AbortController()
    analysisRequest.current = request
    setBusy("Looking for recurring habits and memorable exchanges…")
    // The free AI is sometimes busy for a moment. Wait and ask again rather than giving up on the first "busy".
    const post = async (body: unknown) => {
      for (let attempt = 0; ; attempt++) {
        const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: request.signal })
        const answer = await res.json().catch(() => ({}))
        if (res.ok) return answer
        if (attempt < 2 && /busy/i.test(String(answer?.error))) { await new Promise(r => setTimeout(r, 8000 * (attempt + 1))); if (request.signal.aborted) throw new Error("cancelled"); continue }
        throw new Error(answer?.error)
      }
    }
    const [tagsRes] = await Promise.allSettled([tagsLock.current ? Promise.resolve(null) : post({
      classify: true, names: input.names.map((_, i) => String(i)), samples: input.samples,
      relationshipSamples: input.relationshipSamples,
    })])
    if (request.signal.aborted) return
    // The phrases come first and alone, so the other checks can't use up the AI's allowance before they're done.
    const [slangRes] = await Promise.allSettled([post({ names: input.names.map((_, i) => String(i)), candidates: input.candidates, samples: input.samples })])
    if (request.signal.aborted) return
    const [vetRes, topicRes] = await Promise.allSettled([
      vet.excerpts.length ? post(vet) : Promise.resolve(null),
      built.topics?.list.length || built.crew?.threads.length ? post(topicInput(built.topics, built.crew)) : Promise.resolve(null),
    ])
    if (request.signal.aborted) return
    let next: Recap = { ...built, ai: true }
    const notes: string[] = []
    // Topic counts are the chat's own; the AI only names them. Without it the general names stay.
    if (topicRes.status === "fulfilled" && topicRes.value && next.topics) next = { ...next, topics: applyTopics(next.topics, topicRes.value) }
    if (topicRes.status === "fulfilled" && topicRes.value && next.crew) next = { ...next, crew: applyThreads(next.crew, topicRes.value) }
    if (vetRes.status === "fulfilled" && vetRes.value) next = applyVetting(next, spare, vet, vetRes.value)
    setSwapSrc({ spare, seen: vetRes.status === "fulfilled" && vetRes.value ? verdicts(vet, vetRes.value) : new Map() })
    if (vetRes.status === "rejected") notes.push("The highlight review was unavailable, so these picks come from the chat itself. You can review them before sharing.")
    if (tagsRes.status === "fulfilled" && tagsRes.value) {
      const mode = reviewedRelationship(tagsRes.value, input.relationshipSamples ?? [], built.names.length > 2)
      const moods = pickValid<Mood>(tagsRes.value.moods, MOOD_IDS, 2)
      next = { ...next, mode, modes: [...new Set([mode, ...(input.addedModes ?? [])])], auto: { ...next.auto, by: "ai" } }
      if (moods.length) next = { ...next, mood: moods[0], moods: [...new Set([...moods, ...(input.addedMoods ?? [])])], style: styleRef.current ?? MOOD_STYLE[moods[0]] }
    } else if (!tagsLock.current) notes.push("AI tags were unavailable. Review the suggested relationship and moods before sharing.")
    if (slangRes.status === "fulfilled") {
      const { slang, patterns } = applySlang(input, slangRes.value)
      const shown = slang.length ? slang : fallbackSlang(input)
      next = { ...next, slang: shown, patterns }
      if (!slang.length) notes.push(shown.length ? "The AI didn’t pick out any slang, so these are the phrases you use most." : "The AI didn’t find any slang to explain.")
    } else {
      const m = slangRes.reason instanceof Error && slangRes.reason.message ? ` (${slangRes.reason.message.replace(/\.$/, "")})` : ""
      const phrases = fallbackSlang(input)
      if (phrases.length) next = { ...next, slang: phrases }
      notes.push(`Couldn’t explain your slang right now${m}.${phrases.length ? " These are the phrases you use most, without explanations." : ""}`)
    }
    setBuiltTags({ modes: input.addedModes ?? [], moods: input.addedMoods ?? [] })
    setRecap(next); setAiNote(notes.join(" ")); setBusy(""); setShowReady(true)
  }

  const load = async (file: File, ord?: DateOrder) => {
    analysisRequest.current?.abort()
    fileRef.current = file
    setLoaded(null); setChoices([]); setRecap(null); setLink(""); setShowReady(false)
    setFileName(file.name); setBusy("Reading the chat on this device…"); setError("")
    const buffer = await file.arrayBuffer()
    if (fileRef.current !== file) return
    worker.current?.postMessage({ type: "load", name: file.name, buffer, order: ord }, [buffer])
  }

  const firsts = included.map(firstName)
  const shown = included.map((p, i) => (firsts.filter(f => f === firsts[i]).length > 1 ? p : firsts[i]))
  const isGroup = included.length > 2
  const groupLabel = groupTitle.trim()
  const build = () => {
    if (!loaded || included.length < 2 || mergePending) return
    setBusy("Counting every text…")
    worker.current?.postMessage({ type: "build", options: {
      names_in_file: included, names: shown, ...(isGroup && groupLabel ? { group: groupLabel } : {}),
      modes: modeSel, moods: moodSel, tagsFinal: tagsLock.current, style: styleChoice, sections, range,
      title: isGroup && groupLabel ? `${groupLabel} Wrapped` : "",
      playlist: soundtrack?.playlist, song: soundtrack?.song, audio: soundtrack?.audio,
      letter: letter.trim() || undefined, closing: closing.trim(),
    } })
  }

  // The final Wrapped: the maker's review choices applied on top of the built recap.
  const final = useMemo<Recap | null>(() => {
    if (!recap) return null
    const awards: AwardItem[] = recap.awards.filter(a => !dropped.has(a.id))
    if (custom.name.trim()) awards.push({ id: "custom", name: custom.name.trim(), who: custom.who, line: custom.line.trim() || "No further questions.", custom: true })
    const running = recap.running?.filter(r => !dropped.has(r.id)).slice(0, 3)
    const modes = tagEdits.modes ?? recap.modes ?? [recap.mode]
    const moods = tagEdits.moods ?? recap.moods ?? [recap.mood]
    return {
      ...recap, mode: modes[0] ?? recap.mode, modes, mood: moods[0] ?? recap.mood, moods,
      style: styleChoice ?? (tagEdits.moods && moods[0] ? MOOD_STYLE[moods[0]] : recap.style),
      highlights: recap.highlights.filter(h => !dropped.has(h.id)), awards, ...(running ? { running } : {}),
    }
  }, [recap, dropped, custom, tagEdits, styleChoice])
  const pool = useMemo(() => (recap ? swapPool(swapSrc.spare, recap.highlights, swapSrc.seen) : []), [recap, swapSrc])

  const same = (a: string[], b: string[]) => a.join() === b.join()
  const stale = !!recap && (!same(builtTags.modes, modeSel) || !same(builtTags.moods, moodSel)
    || (!!styleChoice && recap.style !== styleChoice) || !same(recap.sections, sections)
    || !same(recap.names, shown) || !same(recap.range, range) || (recap.group ?? "") !== (isGroup ? groupLabel : "")
    || (recap.playlist ?? "") !== (soundtrack?.playlist ?? "") || (recap.song ?? "") !== (soundtrack?.song ?? "") || (recap.audio ?? "") !== (soundtrack?.audio ?? "")
    || (recap.letter ?? "") !== letter.trim() || recap.closing !== closing.trim())
  const style = styleChoice ?? recap?.style ?? MOOD_STYLE[moodSel[0] ?? "funny"]
  const closingHint = defaultClosing(final?.modes?.length ? final.modes : (modeSel.length ? modeSel : isGroup ? ["group"] : ["friends"]), shown)
  const tagsReady = !!final?.modes?.length && !!final?.moods?.length
  /** Before the build these are the user's own picks; after it, what AI ticked (and any edits). */
  const curModes = final?.modes ?? modeSel, curMoods = final?.moods ?? moodSel
  const pickMode = (id: Mode) => { if (final) { setLink(""); setTagEdits(e => ({ ...e, modes: toggleIn(id)(e.modes ?? final.modes ?? []) })) } else setModeSel(toggleIn(id)) }
  const pickMood = (id: Mood) => { if (final) { setLink(""); setTagEdits(e => ({ ...e, moods: toggleIn(id)(e.moods ?? final.moods ?? []) })) } else setMoodSel(toggleIn(id)) }
  const toggleMusic = () => {
    if (wantMusic) { setWantMusic(false); setMusic(""); return }
    setWantMusic(true); setPersonalize(true)
    setTimeout(() => { musicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); musicRef.current?.focus() }, 80)
  }

  /** Store an encrypted recap with a server-enforced expiration. */
  const makeLink = async () => {
    if (!final || !tagsReady || stale) return
    setBusy("Making your link…"); setLinkNote(""); setLink("")
    const passcode = pass.trim() || undefined
    try {
      const { sealed, key } = await sealShort(final, passcode)
      const res = await fetch("/api/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: isGroup ? (final.group || "group chat") : final.names.join(" and "), sealed }) })
      const answer = await res.json().catch(() => ({}))
      if (!res.ok || typeof answer.slug !== "string" || !Number.isFinite(answer.expiresAt)) throw new Error("Couldn’t make a viewing link. Please try again.")
      setLink(`${location.origin}/w/${answer.slug}${key ? `#${key}` : ""}`)
    } catch {
      setLinkNote("Couldn’t make a viewing link. Please try again.")
    } finally {
      setBusy("")
    }
  }
  const forget = () => {
    analysisRequest.current?.abort()
    worker.current?.postMessage({ type: "forget" })
    setBusy(""); setAiNote("")
    setLoaded(null); setChoices([]); setRecap(null); setFileName(""); setLink(""); setShowReady(false); fileRef.current = null
  }
  const toggle = (id: string) => { setLink(""); setDropped(d => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n }) }

  return (
    <div className="min-h-dvh bg-plum text-cream">
      <div className="mx-auto max-w-[620px] px-5 pb-24 pt-10">
        <p className="kicker text-gold">Wrapped Studio</p>
        <h1 className="display mt-2 text-[clamp(2.4rem,10vw,4rem)] leading-[1.02]">Turn your chat into a <span className="text-coral">Wrapped</span>.</h1>
        <p className="mt-4 flex gap-2 text-[15px] leading-relaxed opacity-85"><ShieldCheck className="mt-0.5 shrink-0 text-mint" size={18} />
          Your device reads the chat file. An AI service receives a sample of words and short exchanges to spot recurring habits and review highlights. You can read the recap and remove highlights before sharing it.</p>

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
              <span className="opacity-80">{loaded.source} · {isGroup ? `${groupLabel || "Group chat"} · ${included.length} people` : `${shown[0]} & ${shown[1]}`} · {shortDate(range[0])} – {shortDate(range[1])}</span>
              <button type="button" onClick={forget} className="inline-flex items-center gap-1 rounded-full bg-cream/10 px-3 py-1.5 text-xs font-bold"><Trash2 size={13} /> Remove</button>
            </div>
          )}
          {loaded && included.length === 2 && (
            <MergeChat key={uploadVersion} worker={worker} disabled={!!busy}
              onPending={() => {
                analysisRequest.current?.abort()
                beforeMerge.current ??= range
                setMergePending(true); setMergeRange(undefined)
                setBusy(""); setRecap(null); setLink(""); setShowReady(false)
              }}
              onAccepted={dates => {
                setTagEdits({})
                setMergePending(false); setMergeRange(dates); setRange(dates)
                setRecap(null); setLink(""); setShowReady(false)
              }}
              onRemove={() => {
                setTagEdits({})
                if (beforeMerge.current) setRange(beforeMerge.current)
                beforeMerge.current = undefined
                setMergePending(false); setMergeRange(undefined)
                setRecap(null); setLink(""); setShowReady(false)
              }}
            />
          )}
        </Step>

        {loaded && <>
          {/* 2. The only two questions */}
          <Step n={2} title={isGroup ? "What is this chat?" : "What are you two?"}>
            <p className="-mt-1 mb-2 text-xs opacity-65">{recap ? "AI read your chat and ticked what fits. Untick anything that doesn’t." : tagsFrom === "reading" ? "Reading your chat to tick what fits…" : tagsFrom === "ai" ? "AI read a few excerpts of your chat and ticked what fits. Untick anything that doesn’t." : tagsFrom === "rules" ? "Ticked from patterns in your chat (AI was unavailable). Change anything that’s wrong." : "Add a chat and the tags that fit are ticked for you."}</p>
            <div className="grid grid-cols-2 gap-2">
              {MODES.filter(m => isGroup || m.id !== "group").map(m => <Card key={m.id} on={curModes.includes(m.id)} onClick={() => pickMode(m.id)} title={m.label} sub={m.blurb} />)}
            </div>
            <Lbl>Mood</Lbl>
            <div className="grid grid-cols-2 gap-2">
              {MOODS.map(m => <Card key={m.id} on={curMoods.includes(m.id)} onClick={() => pickMood(m.id)} title={`${m.emoji} ${m.label}`} sub={m.blurb} />)}
            </div>
            <Lbl>Extras</Lbl>
            <div className="grid grid-cols-2 gap-2">
              <Card on={wantMusic} onClick={toggleMusic} title="🎵 Soundtrack" sub="Add a song to play" />
            </div>
            <button type="button" onClick={build} disabled={!!busy || mergePending || included.length < 2}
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

                {isGroup && <>
                  <Lbl>Group name · your Wrapped is called “{groupLabel || "Group Chat"} Wrapped”</Lbl>
                  <input value={groupTitle} maxLength={40} onChange={e => setGroupTitle(e.target.value)} placeholder="e.g. Lagos Crew" aria-label="Group name" className="field" />
                </>}
                <Lbl>Dates</Lbl>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" aria-label="From" value={range[0]} min={mergeRange?.[0] ?? loaded.firstDay} max={range[1]} onChange={e => setRange([e.target.value || mergeRange?.[0] || loaded.firstDay, range[1]])} className="field" />
                  <input type="date" aria-label="To" value={range[1]} min={range[0]} max={mergeRange?.[1] ?? loaded.lastDay} onChange={e => setRange([range[0], e.target.value || mergeRange?.[1] || loaded.lastDay])} className="field" />
                </div>
                {loaded.quality && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-bold opacity-80">What was read from this file</summary>
                    <ul className="mt-2 space-y-1 opacity-85">
                      <li>{fmt(loaded.quality.texts)} texts counted · {fmt(loaded.quality.media)} photos, videos and voice notes left out · {fmt(loaded.quality.notices)} WhatsApp notices left out{loaded.quality.other ? ` · ${fmt(loaded.quality.other)} other records skipped (omitted media, deleted messages, calls)` : ""}.</li>
                      <li>First text {new Date(loaded.firstDay).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, last text {new Date(loaded.lastDay).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.{loaded.ambiguous ? " If these dates look wrong, switch the date format below." : ""}</li>
                      {loaded.quality.gap.days >= 30 && <li>The longest quiet stretch is {fmt(loaded.quality.gap.days)} days, from {loaded.quality.gap.from}. If that’s not right, part of the chat may be missing from the export.</li>}
                      {loaded.quality.language && <li>{loaded.quality.language}</li>}
                      {loaded.quality.sameAs.length > 0 && <li>Treated as the same person: {loaded.quality.sameAs.map(([a, b]) => `“${a}” as “${b}”`).join(", ")}.</li>}
                    </ul>
                  </details>
                )}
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
                  {SECTIONS.filter(s => !s.only || (s.only === "group") === isGroup).map(s => (
                    <button key={s.id} type="button" aria-pressed={sections.includes(s.id)} onClick={() => setSections(x => x.includes(s.id) ? x.filter(y => y !== s.id) : SECTIONS.map(z => z.id).filter(z => z === s.id || x.includes(z)))} className={`chip ${sections.includes(s.id) ? "on" : ""}`}>
                      {sections.includes(s.id) && <Check size={14} />}{s.label}
                    </button>
                  ))}
                </div>

                {wantMusic && <>
                <Lbl>Soundtrack</Lbl>
                <input ref={musicRef} value={music} onChange={e => setMusic(e.target.value)} aria-label="Soundtrack link" placeholder="Paste a direct audio link or YouTube link" className="field" />
                {music.trim() && (soundtrack
                  ? <p className="mt-1 text-xs text-mint">{soundtrack.audio ? "Plays on repeat from the bottom bar." : "Plays right on the page when they tap Begin Wrapped."}</p>
                  : <p className="mt-1 text-xs text-coral">Use a YouTube link or a direct HTTPS audio link, such as an MP3.</p>)}
                </>}

                <Lbl>Your own award</Lbl>
                <div className="grid gap-2 sm:grid-cols-[1fr_minmax(9rem,1fr)]">
                  <label className="min-w-0">
                    <span className="mb-1 block">Award name</span>
                    <input value={custom.name} maxLength={48} onChange={e => { setCustom({ ...custom, name: e.target.value }); setLink("") }} placeholder="e.g. The Certified Unfunny Comedian" className="field" />
                  </label>
                  <StudioSelect label="Award goes to" value={String(custom.who)}
                    options={shown.map((name, i) => ({ value: String(i), label: name }))}
                    onChange={value => { setCustom({ ...custom, who: +value }); setLink("") }} />
                </div>
                {custom.name && <input value={custom.line} maxLength={160} onChange={e => { setCustom({ ...custom, line: e.target.value }); setLink("") }} placeholder="Why they won" className="field mt-2" />}

                {sections.includes("letter") && <>
                  <Lbl>A letter, in your own words</Lbl>
                  <textarea value={letter} onChange={e => setLetter(e.target.value)} rows={4} maxLength={4000} placeholder={isGroup ? "Dear all," : `Dear ${shown[1]},`} className="field resize-y" />
                </>}

                <Lbl>Last line</Lbl>
                <input value={closing} maxLength={200} onChange={e => setClosing(e.target.value)} placeholder={closingHint} className="field" />
              </div>
            )}
          </Step>
        </>}

        {busy && <Busy text={busy} />}
        {aiNote && <p role="status" className="mt-4 rounded-2xl bg-gold/10 px-4 py-3 text-sm text-gold">{aiNote}</p>}
        {error && <p role="alert" className="mt-4 rounded-2xl bg-coral/15 px-4 py-3 text-sm text-coral">{error}</p>}

        {/* Ready: shown as a pop-up so nobody has to scroll to find it */}
        {recap && final && !showReady && !preview && !busy && (
          <button type="button" onClick={() => setShowReady(true)} className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-[620px] items-center justify-center gap-2 rounded-full bg-gold px-6 py-4 font-extrabold text-plum shadow-2xl">
            <PartyPopper size={18} /> Your Wrapped is ready · open
          </button>
        )}
        {recap && final && showReady && !preview && (
          <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center" onClick={e => { if (e.target === e.currentTarget) setShowReady(false) }}>
          <div role="dialog" aria-modal="true" aria-labelledby="ready-title" className="max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-[28px] bg-plum p-5 text-cream shadow-2xl ring-1 ring-cream/15">
            <div className="flex items-start justify-between gap-3">
              <h2 id="ready-title" className="display text-[clamp(1.8rem,7vw,2.4rem)] leading-tight"><PartyPopper className="mb-1 inline text-gold" size={28} /> Your Wrapped is ready</h2>
              <button type="button" onClick={() => setShowReady(false)} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full bg-cream/10"><X size={18} /></button>
            </div>
            <div className="mt-3">
            {stale && <p className="mb-3 rounded-xl bg-gold/15 px-3 py-2 text-sm text-gold">You changed something. Close this and tap “Update my Wrapped” to apply it.</p>}
            <div className="mb-3 rounded-2xl bg-cream/5 p-3">
              <p className="text-sm font-bold">Relationship and mood</p>
              <p className="mt-1 text-xs opacity-75">{recap.auto?.by === "ai" ? "AI suggestions are selected. Tap any tag to change it." : "Suggested tags are selected. Tap any tag to change it."}</p>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Relationship tags">
                {MODES.filter(m => isGroup || m.id !== "group").map(m => (
                  <button key={m.id} type="button" disabled={!!busy} aria-pressed={final.modes?.includes(m.id)} className={`chip ${final.modes?.includes(m.id) ? "on" : ""}`}
                    onClick={() => { setLink(""); setTagEdits(e => ({ ...e, modes: toggleIn(m.id)(e.modes ?? final.modes ?? []) })) }}>{m.label}</button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Mood tags">
                {MOODS.map(m => (
                  <button key={m.id} type="button" disabled={!!busy} aria-pressed={final.moods?.includes(m.id)} className={`chip ${final.moods?.includes(m.id) ? "on" : ""}`}
                    onClick={() => { setLink(""); setTagEdits(e => ({ ...e, moods: toggleIn(m.id)(e.moods ?? final.moods ?? []) })) }}>{m.emoji} {m.label}</button>
                ))}
              </div>
              {(tagEdits.modes || tagEdits.moods) && <button type="button" disabled={!!busy} className="mt-2 text-xs font-bold underline" onClick={() => { setTagEdits({}); setLink("") }}>Restore suggested tags</button>}
              {!tagsReady && <p className="mt-2 text-xs text-gold" role="status">Choose at least one relationship and one mood to continue.</p>}
            </div>
            <p className="text-sm opacity-80">{fmt(recap.stats.texts)} {recap.stats.texts === 1 ? "text" : "texts"}, {final.highlights.length} {final.highlights.length === 1 ? "highlight" : "highlights"} and {final.awards.length} {final.awards.length === 1 ? "award" : "awards"}.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setPreview(true)} disabled={!tagsReady || stale} className="inline-flex items-center justify-center gap-2 rounded-full bg-cream px-4 py-3.5 font-extrabold text-plum disabled:opacity-50"><Eye size={18} /> Preview</button>
              <button type="button" onClick={makeLink} disabled={!!busy || stale || !tagsReady} className="inline-flex items-center justify-center gap-2 rounded-full bg-gold px-4 py-3.5 font-extrabold text-plum disabled:opacity-50"><Link2 size={18} /> Get link</button>
            </div>

            {link && (
              <div className="mt-4 rounded-2xl bg-cream/5 p-3">
                <p className="break-all font-mono text-[13px] leading-snug">{link.length > 160 ? link.slice(0, 160) + "…" : link}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800) }} className="inline-flex items-center gap-1.5 rounded-full bg-cream px-4 py-2 text-sm font-extrabold text-plum">{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy link"}</button>
                  <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-4 py-2 text-sm font-bold">Open it</a>
                </div>
                <p className="mt-3 text-xs leading-relaxed opacity-65">This link expires 24 hours after it was created. Your Wrapped is encrypted before it’s saved.</p>
              </div>
            )}
            {linkNote && <p role="alert" className="mt-2 text-sm text-gold">{linkNote}</p>}

            {/* Optional extras, closed by default */}
            <details className="mt-4 rounded-2xl bg-cream/5 px-4 py-3">
              <summary className="cursor-pointer text-sm font-bold">Edit your story: pin, swap or add moments ({final.highlights.length})</summary>
              <StoryEditor recap={recap} setRecap={setRecap} pool={pool} dropped={dropped} toggle={toggle} worker={worker.current} onChange={() => setLink("")} />
              <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider opacity-70">Awards</p>
              <div className="space-y-2">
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
            </div>
          </div>
          </div>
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
function Card({ on, onClick, title, sub }: { on: boolean; onClick?: () => void; title: string; sub: string }) {
  const label = <><span className="block font-extrabold">{title}</span><span className="block text-xs leading-snug opacity-70">{sub}</span></>
  const className = `rounded-2xl px-3 py-3 text-left transition ${on ? "bg-cream text-plum" : "bg-cream/5 hover:bg-cream/10"}`
  if (!onClick) return <div className={className}>{label}</div>
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={className}>{label}</button>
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
