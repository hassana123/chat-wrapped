"use client"
// The deck for a generated Wrapped. Every slide reads from the Recap; the
// mode (couple / friends / …), mood and style only change words, order and colour.
import { useMemo, type ReactNode } from "react"
import Link from "next/link"
import { motion, useReducedMotion } from "framer-motion"
import { RotateCcw, Sparkles } from "lucide-react"
import { top, type Mode, type Mood, type Recap, type Style } from "@/lib/generic"
import { phrase } from "@/lib/slang"
import { fmt, hourLabel, longDate, monthName, shortDate, weekday } from "@/lib/story"
import Deck, { type DeckSlide } from "./deck"
import SummaryCard from "./summary-card"
import { persona } from "@/lib/persona"
import { findCast, hasLead, laughRate } from "@/lib/cast"
import { Bars, Clock, Hero, Lead, Sub } from "./slides"
import { Award, Chat, CountUp, ChatHeader, Choice, Details, Frame, HeadToHead, Kicker, Rise, Row } from "./ui"

export const MODES: { id: Mode; label: string; wrapped: string; blurb: string }[] = [
  { id: "couple", label: "Couple", wrapped: "Dating Wrapped", blurb: "For the two of you" },
  { id: "situationship", label: "Situationship", wrapped: "Situationship Wrapped", blurb: "Whatever this is" },
  { id: "friends", label: "Friends", wrapped: "Friendship Wrapped", blurb: "Good friends, good chats" },
  { id: "besties", label: "Best friends", wrapped: "Besties Wrapped", blurb: "Your ride-or-die" },
  { id: "family", label: "Family", wrapped: "Family Wrapped", blurb: "Siblings, parents, cousins" },
  { id: "group", label: "Group chat", wrapped: "Group Chat Wrapped", blurb: "Everyone in the chat" },
]
/** "Friendship Wrapped", or a mix like "Friends & Family Wrapped". */
export function wrappedTitle(modes: Mode[]) {
  if (modes.includes("group")) return "Group Chat Wrapped"
  if (modes.length === 1) return MODES.find(m => m.id === modes[0])?.wrapped ?? "Chat Wrapped"
  return `${modes.map(m => MODES.find(x => x.id === m)?.label ?? m).join(" & ")} Wrapped`
}
export const modeLabel = (modes: Mode[]) => modes.map(m => MODES.find(x => x.id === m)?.label ?? m).join(" + ")
export const MOODS: { id: Mood; label: string; emoji: string; blurb: string }[] = [
  { id: "romantic", label: "Romantic", emoji: "💌", blurb: "Soft words, sweet moments first" },
  { id: "funny", label: "Funny", emoji: "😂", blurb: "Roasts and the biggest laughs" },
  { id: "unhinged", label: "Unhinged", emoji: "🌀", blurb: "Chaos, capitals, no filter" },
  { id: "soft", label: "Calm", emoji: "🕯️", blurb: "Gentle and nostalgic" },
]
export const STYLES: { id: Style; label: string; swatch: string[] }[] = [
  { id: "plum", label: "Midnight", swatch: ["#21152F", "#FF5B65", "#B69CFF"] },
  { id: "coral", label: "Coral pop", swatch: ["#FF5B65", "#21152F", "#FFD66B"] },
  { id: "lilac", label: "Dreamy", swatch: ["#B69CFF", "#F7F0E8", "#21152F"] },
  { id: "mint", label: "Fresh", swatch: ["#58C9B4", "#F7F0E8", "#21152F"] },
  { id: "gold", label: "Golden hour", swatch: ["#FFD66B", "#FF5B65", "#21152F"] },
]
const ROTATION: Record<Style, string[]> = {
  plum: ["t-plum", "t-coral", "t-night", "t-lilac", "t-gold", "t-cream", "t-mint"],
  coral: ["t-coral", "t-plum", "t-gold", "t-night", "t-cream", "t-lilac", "t-mint"],
  lilac: ["t-lilac", "t-night", "t-cream", "t-coral", "t-plum", "t-gold", "t-mint"],
  mint: ["t-mint", "t-plum", "t-cream", "t-coral", "t-night", "t-gold", "t-lilac"],
  gold: ["t-gold", "t-plum", "t-coral", "t-cream", "t-night", "t-lilac", "t-mint"],
}
const COVER: Record<Style, { bg: string; tag: string; x: string; button: string }> = {
  plum: { bg: "t-plum", tag: "text-gold", x: "text-coral", button: "bg-coral text-plum" },
  coral: { bg: "t-coral", tag: "text-plum", x: "text-cream", button: "bg-plum text-cream" },
  lilac: { bg: "t-lilac", tag: "text-plum", x: "text-coral", button: "bg-plum text-cream" },
  mint: { bg: "t-mint", tag: "text-plum", x: "text-cream", button: "bg-plum text-cream" },
  gold: { bg: "t-gold", tag: "text-coral", x: "text-coral", button: "bg-plum text-cream" },
}

/** Headlines by mood. Numbers always come from the stats; only the framing changes. */
const LINES: Record<Mood, Record<string, string>> = {
  romantic: { total: "Every one of these was a little “thinking of you”.", streak: "Not one day without each other.", who: "Who reached out more?", hour: "Your favourite hour together", night: "Who stays up for whom?", emoji: "Your love language, in emoji", sig: "Words that are so them", hl: "Moments worth keeping", aw: "For services to this relationship" },
  funny: { total: "Your thumbs would like a word.", streak: "Touching grass? Not on these days.", who: "Who simply cannot stop texting?", hour: "Peak yapping hour", night: "Who is the menace texting at 3 AM?", emoji: "The emoji doing all the work", sig: "Catchphrases, allegedly", hl: "The roast archive", aw: "Very official, very serious awards" },
  unhinged: { total: "This is a cry for help (affectionate).", streak: "A streak no one asked for.", who: "Who’s the bigger chat goblin?", hour: "The witching hour of yapping", night: "Sleep is for people without group chats", emoji: "Exhibit A: emoji crimes", sig: "Things only they would type", hl: "Evidence for the court", aw: "Awards nobody asked for" },
  soft: { total: "A lot of little hellos.", streak: "Day after day, you showed up.", who: "Who reached out more?", hour: "When the chat comes alive", night: "The late-night talker", emoji: "Small faces, big feelings", sig: "Little words that are theirs", hl: "Pages from the chat", aw: "Gentle awards" },
}
const ORDER: Record<Mood, string[]> = {
  romantic: ["love", "romantic", "first", "everyday", "funny", "unhinged"],
  funny: ["funny", "unhinged", "first", "everyday", "love", "romantic"],
  unhinged: ["unhinged", "funny", "first", "everyday", "love", "romantic"],
  soft: ["first", "everyday", "love", "romantic", "funny", "unhinged"],
}
export const defaultClosing = (mode: Mode | Mode[], names: string[]) => {
  const m = Array.isArray(mode) ? (mode.includes("group") ? "group" : mode[0]) : mode
  return {
    couple: "Every text was a small way of saying: I chose you today. Here’s to the next chapter.",
    situationship: "We never named it, but the chat remembers everything. To whatever comes next.",
    friends: "Good chats, good people. Same time next year?",
    besties: `${names[0]} and ${names[1]}: still the best group chat of two.`,
    family: "Same blood, same jokes, same chat. Here’s to more of it.",
    group: `${names.length} people, one chat, zero chill. Same time next year?`,
  }[m] ?? "Here’s to more of it."
}

export function RecapDeck({ recap: r, onExit }: { recap: Recap; onExit?: () => void }) {
  const slides = useMemo(() => buildRecapSlides(r), [r])
  const chapters = [...new Set(slides.map(s => s.chapter))]
  return <Deck slides={slides} chapters={chapters} playlist={r.playlist} song={r.song} onExit={onExit} cover={begin => <RecapCover r={r} onBegin={begin} />} />
}

function buildRecapSlides(r: Recap): DeckSlide[] {
  const s = r.stats, [A, B] = r.names
  const n = r.names.length, group = n > 2
  const modes = r.modes?.length ? r.modes : [r.mode]
  const owner = (w: number) => (w < 0 || w >= n ? (group ? "Everyone" : "Both of you") : r.names[w])
  /** "Ada 120 · Ben 80 · Cy 12", biggest first. */
  const split = (v: number[], k = 3) => v.map((x, i) => [r.names[i], x] as const).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, k).map(([nm, x]) => `${nm} ${fmt(x)}`).join(" · ")
  /** Two people: guess-who bars. A group: guess who's top, then the ranking. */
  const contest = (question: string, values: number[], unit: string, reveal: ReactNode) => group
    ? <Choice question={question} options={values.map((x, i) => i).sort((a, b) => values[b] - values[a]).slice(0, 4).map(i => r.names[i]).sort()} answer={r.names[top(values)]} reveal={<div>{reveal}<Ranking names={r.names} values={values} unit={unit} /></div>} />
    : <HeadToHead names={[A, B]} question={question} values={{ [A]: values[0], [B]: values[1] }} unit={unit} reveal={() => reveal} />
  // Several moods mix: each headline takes its wording from one of the chosen moods in turn.
  const moods = r.moods?.length ? r.moods : [r.mood]
  const L = Object.fromEntries(Object.keys(LINES.funny).map((k, i) => [k, LINES[moods[i % moods.length]][k]])) as Record<string, string>
  const rot = ROTATION[r.style]
  const slides: DeckSlide[] = []
  const add = (chapter: string, id: string, render: (theme: string, api: { replay: () => void }) => ReactNode) => {
    const theme = rot[slides.length % rot.length]
    slides.push({ id, chapter, render: api => render(theme, api) })
  }
  const on = (x: string) => r.sections.includes(x as never)

  if (on("numbers")) {
    const ch = "By the numbers"
    const habits = r.conversation
    add(ch, "total", t => (
      <Frame theme={t}>
        <Kicker>{shortDate(r.range[0])} – {shortDate(r.range[1])}</Kicker>
        <Hero><span className="num"><span className="accent"><CountUp value={s.texts} /></span></span></Hero>
        <Lead>{group ? `texts from ${n} people${r.group ? ` in “${r.group}”` : ""}.` : `texts between ${A} and ${B}.`}</Lead>
        <Sub>{L.total} That’s about {fmt(s.perDay)} a day.</Sub>
        <Rise delay={1.4} className="mt-6"><Details label="How we counted" title="How we counted">
          <p className="text-sm leading-relaxed">Only typed messages count. Photos, videos, voice notes, stickers, calls, deleted or unsent messages and app notices were removed first ({fmt(r.excluded - (r.excludedByMaker ?? 0))} records), including captions attached to media.</p>
          {!!r.excludedByMaker && <p className="mt-2 text-sm">{fmt(r.excludedByMaker)} messages were left out by the creator.</p>}
          <div className="mt-4">{s.months.map(m => <Row key={m.m} label={monthName(m.m)} a={fmt(m.n)} />)}</div>
        </Details></Rise>
      </Frame>
    ))
    add(ch, "streak", t => (
      <Frame theme={t}>
        <Kicker>Longest streak</Kicker>
        <Hero><span className="num"><CountUp value={s.streak.days} /></span></Hero>
        <Lead>days in a row, {shortDate(s.streak.from)} to {shortDate(s.streak.to)}.</Lead>
        <Sub>{L.streak} You texted on {fmt(s.active)} of {fmt(s.days)} days{s.quietest ? `; the longest quiet spell was ${s.quietest.days} ${s.quietest.days === 1 ? "day" : "days"} from ${shortDate(s.quietest.from)}` : ""}.</Sub>
      </Frame>
    ))
    if (habits) add(ch, "conversation-rhythm", t => (
      <Frame theme={t}>
        <Kicker>Measured from the merged chat</Kicker>
        <h2 className="display mt-2 text-[clamp(2rem,9vw,3rem)]">How conversations began and ended</h2>
        <div className="mt-4">
          <Row label="Started the conversation" a={split(habits.starts)} />
          <Row label="Last text before 6 quiet hours" a={split(habits.ends) || "None"} />
          <Row label="Texted after a day of quiet" a={split(habits.revivals) || "None"} />
          {habits.goodnights.some(Boolean) && <Row label="First to say goodnight" a={split(habits.goodnights)} />}
        </div>
        {habits.longest && <Sub>{r.names[habits.longest.who]} sent the longest text, {fmt(habits.longest.chars)} characters on {shortDate(habits.longest.day)}.</Sub>}
      </Frame>
    ))
    if (habits && habits.months.length > 1) add(ch, "conversation-change", t => {
      const first = habits.months[0], last = habits.months[habits.months.length - 1]
      const peak = habits.months.reduce((best, month) => month.perActiveDay > best.perActiveDay ? month : best, first)
      return (
        <Frame theme={t}>
          <Kicker>Measured from the merged chat</Kicker>
          <h2 className="display mt-2 text-[clamp(2rem,9vw,3rem)]">How the chat changed</h2>
          <div className="mt-4">
            {[first, last].map(m => <Row key={m.month} label={monthName(m.month)} a={`${fmt(m.perActiveDay)} texts per active day · ${fmt(m.avgChars)} characters per text`} />)}
          </div>
          <Sub>{monthName(peak.month)} had the most texts per active day, at {fmt(peak.perActiveDay)}.</Sub>
        </Frame>
      )
    })
    add(ch, "who", t => (
      <Frame theme={t}>
        {contest(L.who, s.per, "texts", (
          <p className="text-[17px] font-semibold leading-snug">{r.names[top(s.per)]} sent {Math.round(Math.max(...s.per) / s.texts * 100)}% of the texts.{top(s.words) !== top(s.per) ? ` But ${r.names[top(s.words)]} wrote the most words: ${fmt(Math.max(...s.words))}.` : ""}</p>
        ))}
      </Frame>
    ))
    add(ch, "hour", t => (
      <Frame theme={t}>
        <Kicker>{L.hour}</Kicker>
        <h2 className="display mt-3 text-[clamp(3rem,15vw,5.4rem)]">{hourLabel(s.peakHour)}</h2>
        <Clock hours={s.hours} peak={s.peakHour} />
        <Sub delay={1.2}>The busiest day in this recap was {weekday(s.busiest.day)} {longDate(s.busiest.day)}, with {fmt(s.busiest.count)} texts.</Sub>
      </Frame>
    ))
    // When the chat peaked: a square per month, the busiest one lit up.
    if (s.months.length >= 3) {
      const peak = s.months.reduce((b, m) => (m.n > b.n ? m : b), s.months[0])
      const max = peak.n
      add(ch, "month", t => (
        <Frame theme={t}>
          <Kicker>Busiest month</Kicker>
          <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">{group ? "Here’s when the group peaked." : "Here’s when you two peaked."}</p>
          <Rise delay={1.6}><h2 className="display mt-4 text-[clamp(3rem,15vw,5.2rem)] leading-none">{monthName(peak.m, "long").split(" ")[0]}</h2></Rise>
          <Rise delay={1.8}><p className="num mt-2 text-lg font-bold">{fmt(peak.n)} texts{s.months.length > 12 ? ` · ${peak.m.slice(0, 4)}` : ""}</p></Rise>
          <div className="mt-8 flex flex-wrap gap-1.5" role="img" aria-label={s.months.map(m => `${monthName(m.m)}: ${m.n}`).join(", ")}>
            {s.months.slice(-24).map((m, i) => (
              <div key={m.m} className="flex flex-col items-center gap-1">
                <motion.div className="size-[clamp(18px,5.5vw,26px)] rounded-md" style={{ background: "var(--fg)" }}
                  initial={{ opacity: 0.12, scale: 0.6 }} animate={{ opacity: m.m === peak.m ? 1 : 0.15 + 0.5 * (m.n / max), scale: m.m === peak.m ? 1.15 : 1 }} transition={{ delay: 0.3 + i * 0.06, duration: 0.4 }} />
                <span className="text-[10px] font-bold opacity-70">{monthName(m.m, "short")[0]}</span>
              </div>
            ))}
          </div>
        </Frame>
      ))
    }
    // Busiest weekday: all seven in outline, the winner filled in.
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    const wd = (i: number) => s.weekdays[(i + 1) % 7]
    const bestDay = days.reduce((b, _, i) => (wd(i) > wd(b) ? i : b), 0)
    add(ch, "weekday", t => (
      <Frame theme={t}>
        <Kicker>Busiest day of the week</Kicker>
        <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">{group ? "The group’s favourite day." : "Your favourite day to text."}</p>
        <div className="mt-6 space-y-0.5">
          {days.map((d, i) => (
            <motion.p key={d} className="display text-[clamp(2rem,10vw,3.3rem)] leading-[1.02]"
              style={{ color: i === bestDay ? "var(--fg)" : "transparent", WebkitTextStroke: "1.5px var(--fg)" }}
              initial={{ opacity: 0, x: -12 }} animate={{ opacity: i === bestDay ? 1 : 0.55, x: 0 }} transition={{ delay: 0.2 + i * 0.08 + (i === bestDay ? 0.9 : 0), duration: 0.4 }}>{d}</motion.p>
          ))}
        </div>
        <Sub delay={1.6}>{fmt(wd(bestDay))} texts on {days[bestDay]}s, {Math.round((wd(bestDay) / Math.max(1, s.texts)) * 100)}% of the whole {group ? "group chat" : "chat"}.</Sub>
      </Frame>
    ))
    add(ch, "night", t => (
      <Frame theme={t}>
        {contest(L.night, s.night, "after midnight", (
          <p className="text-[17px] font-semibold leading-snug">Between midnight and 4 AM. Meanwhile the 5–7 AM shift belongs to {r.names[top(s.early)]} ({fmt(Math.max(...s.early))} texts).</p>
        ))}
      </Frame>
    ))
    if (r.official && s.sinceOfficial) add(ch, "official", t => (
      <Frame theme={t}>
        <Kicker>Since {longDate(r.official!)}</Kicker>
        <Hero><span className="num"><CountUp value={s.sinceOfficial!.texts} /></span></Hero>
        <Lead>texts since it became official.</Lead>
        <Sub>{fmt(s.sinceOfficial!.days)} days of it.</Sub>
      </Frame>
    ))
  }

  if (on("talk")) {
    const ch = "How you talk"
    if (s.emojis.length >= 4) {
      const first = s.emojis[0]
      const opts = s.emojis.slice(0, 4).map(e => e.e).sort()
      add(ch, "emoji", t => (
        <Frame theme={t}>
          <Kicker>{L.emoji}</Kicker>
          <Choice markAnswer question="Which emoji did you send most?" options={opts} answer={first.e} reveal={
            <div>
              <p className="text-[17px] font-semibold" role="status">{first.e} was sent {fmt(first.n)} {first.n === 1 ? "time" : "times"}.</p>
              <p className="mt-1 text-sm">{split(first.by)}</p>
              <div className="mt-3">{s.emojis.slice(1, 6).map(e => <Row key={e.e} label={e.e} a={fmt(e.n)} />)}</div>
            </div>
          } />
        </Frame>
      ))
    }
    if (r.slang?.length) {
      const slang = r.slang
      add(ch, "slang", t => (
        <Frame theme={t}>
          <Kicker>{L.sig}</Kicker>
          <h2 className="display mt-3 text-[clamp(2rem,9vw,3rem)] leading-[1.05]">Your own dictionary.</h2>
          <div className="mt-5 space-y-2">
            {slang.slice(0, 4).map((g, i) => (
              <Rise key={g.term} delay={0.35 + i * 0.12}>
                <div className="soft rounded-2xl px-4 py-2.5">
                  <p className="text-[16px] font-bold leading-snug">“<Phrase text={g.uses[0]?.text ?? g.term} term={g.term} />”</p>
                  <p className="mt-0.5 text-[13px] leading-snug opacity-80"><b>{g.term}</b>: {g.meaning} <span className="num whitespace-nowrap opacity-75">· {owner(g.who)}, {fmt(g.n.reduce((a, b) => a + b, 0))}×</span></p>
                </div>
              </Rise>
            ))}
          </div>
        </Frame>
      ))
    } else if (s.signatures.length) add(ch, "signatures", t => (
      <Frame theme={t}>
        <Kicker>{L.sig}</Kicker>
        <h2 className="display mt-3 text-[clamp(2rem,9vw,3rem)] leading-[1.05]">Say it and we know who you are.</h2>
        <div className="mt-6 space-y-2.5">
          {s.signatures.slice(0, 5).map((g, i) => (
            <Rise key={g.word} delay={0.4 + i * 0.15}>
              <div className="soft flex items-baseline justify-between gap-3 rounded-2xl px-4 py-3">
                <span className="text-xl font-extrabold">“{g.word}”</span>
                <span className="num text-right text-sm font-bold">{r.names[g.who]} {fmt(g.n)} · {group ? "everyone else" : r.names[1 - g.who]} {fmt(g.other)}</span>
              </div>
            </Rise>
          ))}
        </div>
      </Frame>
    ))
    if (r.patterns?.length) add(ch, "patterns", t => (
      <Frame theme={t}>
        <h2 className="display text-[clamp(2rem,9vw,3rem)] leading-[1.05]">What keeps coming up</h2>
        <ul className="mt-5 space-y-3 text-[17px] leading-snug">
          {r.patterns?.map(p => <li key={p} className="soft rounded-2xl px-4 py-3">{p}</li>)}
        </ul>
        <Sub>Patterns AI spotted across several exchanges.</Sub>
      </Frame>
    ))
  }

  if (on("topics") && r.topics?.list.length) {
    const tp = r.topics, ch = "What you talked about"
    const pct = (c: number) => Math.max(1, Math.round((c / Math.max(1, tp.convos)) * 100))
    const title = (x: (typeof tp.list)[number]) => x.label || x.name
    add(ch, "topics", t => (
      <Frame theme={t}>
        <Kicker>Chapter · What you talked about</Kicker>
        <h2 className="display mt-3 text-[clamp(2.2rem,10vw,3.4rem)] leading-[1.02]">{group ? "What this chat runs on" : "What you two talk about"}</h2>
        {tp.overall && <Rise delay={0.3}><p className="serif mt-3 text-[18px] italic leading-snug">{tp.overall}</p></Rise>}
        <div className="mt-6 space-y-3">
          {tp.list.map((x, i) => (
            <Rise key={x.id} delay={0.5 + i * 0.15}>
              <div className="flex items-baseline justify-between gap-3 text-[15px] font-bold"><span>{x.emoji} {title(x)}</span><span className="num shrink-0 opacity-80">{pct(x.convos)}%</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-current/15"><motion.div className="h-full rounded-full bg-current" initial={{ width: 0 }} animate={{ width: `${pct(x.convos) / pct(tp.list[0].convos) * 100}%` }} transition={{ delay: 0.6 + i * 0.15, duration: 0.8 }} /></div>
            </Rise>
          ))}
        </div>
        <Details label="How we worked this out" title="How we worked this out">
          <p>Every text was read on this device. A new conversation starts after 90 minutes of quiet; that gives {fmt(tp.convos)} conversations of four texts or more. Each text is checked against word lists for each topic, and a conversation’s main topics are the one or two it mentions most. The percentage is the share of conversations where that topic was a main one.</p>
          {tp.list.some(x => x.label || x.summary) || tp.overall ? <p className="text-sm opacity-70">The topic names and one-line descriptions were written by AI from a few short excerpts; the counts come from the chat itself.</p> : null}
        </Details>
      </Frame>
    ))
    for (const x of tp.list.slice(0, 3)) add(ch, x.id, t => {
      const e = x.examples[0]
      const ex = e && { title: "", date: e.day, lines: e.lines.map(l => ({ sender: r.names[l.who], text: l.text, at: l.at, key: l.key, skipped: l.skipped })) }
      const mostly = top(x.by)
      return (
        <Frame theme={t} align="top">
          <Kicker>{x.emoji} {x.name} · main topic in {fmt(x.convos)} conversations</Kicker>
          <h2 className="display mt-3 text-[clamp(2.1rem,10vw,3.4rem)] leading-[1.02] [overflow-wrap:anywhere]">{title(x)}</h2>
          {x.summary && <Rise delay={0.3}><p className="serif mt-3 text-[17px] italic leading-snug">{x.summary}</p></Rise>}
          <Rise delay={0.5}><p className="num mt-3 text-sm font-bold opacity-80">{fmt(x.texts)} texts{x.by[mostly] > 0 && x.by.filter(v => v > 0).length > 1 ? `, most from ${r.names[mostly]}` : ""}{x.peak ? ` · peaked in ${monthName(x.peak)}` : ""}</p></Rise>
          {x.signature.length > 0 && <Rise delay={0.6}><div className="mt-3 flex flex-wrap gap-1.5">{x.signature.slice(0, 5).map(w => <span key={w} className="rounded-full border border-current/30 px-2.5 py-0.5 text-[13px] font-semibold">{w}</span>)}</div></Rise>}
          {ex && <><p className="kicker mb-2 mt-5 opacity-70">For example · {longDate(ex.date)}</p><Chat ex={ex} right={A} delay={0.8} compact /></>}
        </Frame>
      )
    })
  }

  if (on("threads") && group && r.crew?.threads.length) {
    const cr = r.crew, ch = "Biggest conversations"
    const talkers = s.per.filter(x => x > 0).length
    // A big group with many quiet members opens on that; otherwise just the chapter.
    const silent = cr.quiet >= 3 && cr.quiet / Math.max(1, talkers) >= 0.2
    add(ch, "crew", t => silent ? (
      <Frame theme={t}>
        <Kicker>Chapter · Biggest conversations</Kicker>
        <Hero><span className="accent"><CountUp value={cr.quiet} /></span></Hero>
        <Lead>of {fmt(talkers)} members sent three texts or fewer.</Lead>
        <Sub delay={0.8}>The silent majority. Meanwhile {split(s.per, 3)} did most of the talking.</Sub>
      </Frame>
    ) : (
      <Frame theme={t}>
        <Kicker>Chapter · Biggest conversations</Kicker>
        <h2 className="display mt-3 text-[clamp(2.4rem,11vw,3.8rem)] leading-[1.02]">When everyone showed up</h2>
        <Sub>The conversations that pulled the most people in. {split(s.per, 3)} did most of the talking overall.</Sub>
      </Frame>
    ))
    const KIND = { debate: "🔥 The great debate", banter: "😂 Peak banter", thread: "💬 Everyone weighed in" } as const
    const span = (ms: number) => { const m = Math.round(ms / 60_000); return m < 90 ? `${m} minutes` : `${Math.round(m / 60)} hours` }
    for (const th of cr.threads.slice(0, 3)) add(ch, th.id, t => {
      const ex = { title: "", date: th.day, lines: th.lines.map(l => ({ sender: r.names[l.who], text: l.text, at: l.at, key: false, skipped: l.skipped })) }
      return (
        <Frame theme={t} align="top">
          <Kicker>{KIND[th.kind]} · {longDate(th.day)}</Kicker>
          <h2 className="display mt-3 text-[clamp(2rem,9vw,3.2rem)] leading-[1.02] [overflow-wrap:anywhere]">{th.title || (th.kind === "debate" ? "The day nobody agreed" : th.kind === "banter" ? "The group was on one" : "The whole group showed up")}</h2>
          {th.summary && <Rise delay={0.3}><p className="serif mt-3 text-[17px] italic leading-snug">{th.summary}</p></Rise>}
          <Rise delay={0.5}><p className="num mt-3 text-sm font-bold opacity-80">{fmt(th.people)} people · {fmt(th.texts)} texts in {span(th.to - th.from)}{th.laughs ? ` · ${fmt(th.laughs)} laughs` : ""}</p></Rise>
          <Rise delay={0.6}><p className="mt-1 text-sm opacity-80">Started by {r.names[th.starter]} · loudest: {split(th.by, 3)}</p></Rise>
          {!!th.lines.length && <><p className="kicker mb-2 mt-5 opacity-70">A taste of it</p><Chat ex={ex} right={A} delay={0.8} compact /></>}
        </Frame>
      )
    })
  }

  if (on("dynamics") && group && r.crew) {
    const cr = r.crew, ch = "Group dynamics"
    // Funniest: the share of someone's texts that got a laugh, among people with 30+ texts (so it isn't just who talks most).
    const rate = laughRate(r)
    if (hasLead(rate)) {
      const w = top(rate)
      add(ch, "funniest", t => (
        <Frame theme={t}>
          <Kicker>Chapter · Group dynamics</Kicker>
          <Choice question="Who’s the funniest person in the group?" options={rate.map((x, i) => i).sort((a, b) => rate[b] - rate[a]).slice(0, 4).map(i => r.names[i]).sort()} answer={r.names[w]}
            reveal={<div>
              <p className="text-[17px] font-semibold leading-snug">{rate[w]}% of {r.names[w]}’s texts got someone laughing within a few messages: {fmt(cr.funny[w])} of {fmt(s.per[w])}.{top(cr.funny) !== w ? ` ${r.names[top(cr.funny)]} drew the most laughs overall (${fmt(Math.max(...cr.funny))}), but talks a lot more.` : ""}</p>
              <Ranking names={r.names} values={rate} unit="% of texts that got a laugh" />
              <p className="mt-2 text-xs opacity-70">Share of each person’s texts that got a laugh. Members with 30+ texts.</p>
            </div>} />
        </Frame>
      ))
    }
    if (hasLead(cr.hype)) add(ch, "hype", t => (
      <Frame theme={t}>
        {contest("Who laughs at everyone’s jokes?", cr.hype, "laughing replies", (
          <p className="text-[17px] font-semibold leading-snug">{r.names[top(cr.hype)]} answered someone else’s text with a laugh {fmt(Math.max(...cr.hype))} times. Every group needs a hype person.</p>
        ))}
      </Frame>
    ))
    const duo = cr.duos[0]
    if (duo && duo.n >= 10) add(ch, "duo", t => (
      <Frame theme={t}>
        <Kicker>The group’s best duo</Kicker>
        <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">Two people kept this chat going.</p>
        <Rise delay={1.2}><h2 className="display mt-5 text-[clamp(2.4rem,11vw,4rem)] leading-[1.02] [overflow-wrap:anywhere]">{r.names[duo.a]} <span className="accent">&</span> {r.names[duo.b]}</h2></Rise>
        <Lead delay={1.6}>{fmt(duo.n)} times one answered the other within five minutes.</Lead>
        {cr.duos.length > 1 && <Sub delay={2}>Runners-up: {cr.duos.slice(1).map(d => `${r.names[d.a]} & ${r.names[d.b]} (${fmt(d.n)})`).join(", ")}.</Sub>}
      </Frame>
    ))
    const cb = cr.comeback
    if (cb) add(ch, "comeback", t => (
      <Frame theme={t}>
        <Kicker>Comeback of the year</Kicker>
        <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">{r.names[cb.who]} went quiet for</p>
        <Hero><span className="accent"><CountUp value={cb.days} /></span></Hero>
        <Lead>days, from {longDate(cb.from)} to {longDate(cb.back)}.</Lead>
        <Sub delay={1.2}>And then came back like nothing happened.</Sub>
      </Frame>
    ))
    const bd = cr.busiestDay
    if (bd) add(ch, "busiest-day", t => (
      <Frame theme={t}>
        <Kicker>The day the group exploded</Kicker>
        <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">{weekday(bd.day)} {longDate(bd.day)}</p>
        <Hero><span className="accent"><CountUp value={bd.count} /></span></Hero>
        <Lead>texts in one day{s.perDay > 0 ? `, about ${Math.round(bd.count / s.perDay)}× the daily average` : ""}.</Lead>
        <Sub delay={1.2}>{r.names[bd.who]} alone sent {fmt(bd.n)} of them.{cr.threads.some(x => x.day === bd.day && x.title) ? ` It was the day of “${cr.threads.find(x => x.day === bd.day && x.title)!.title}”.` : ""}</Sub>
      </Frame>
    ))
  }

  // Meet the cast: a role for each regular, four to a slide.
  const cast = on("dynamics") && group ? findCast(r) : []
  for (let k = 0; k < cast.length; k += 4) add("Group dynamics", `cast-${k}`, t => (
    <Frame theme={t} align="top">
      <Kicker>Meet the cast{cast.length > 4 ? ` · ${k / 4 + 1} of ${Math.ceil(cast.length / 4)}` : ""}</Kicker>
      {k === 0 && <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">Every group chat has its characters.</p>}
      <div className="mt-5 space-y-3.5">
        {cast.slice(k, k + 4).map((c, j) => (
          <Rise key={c.who} delay={0.4 + j * 0.45}>
            <div className="soft flex items-start gap-3 rounded-2xl p-3.5">
              <span className="text-[2rem] leading-none" aria-hidden>{c.emoji}</span>
              <div className="min-w-0">
                <p className="kicker opacity-70">{c.role}</p>
                <p className="display mt-0.5 text-[clamp(1.4rem,6.5vw,2rem)] leading-tight [overflow-wrap:anywhere]">{r.names[c.who]}</p>
                <p className="mt-1 text-sm font-semibold opacity-85">{c.why}</p>
              </div>
            </div>
          </Rise>
        ))}
      </div>
      {k + 4 >= cast.length && <Details label="How roles were given" title="How roles were given">
        <p>Everyone with 20 or more texts is in the cast. Each role goes to the person who does it most compared with the other regulars (for example the share of their texts that got a laugh), and each person gets one role. Someone who doesn’t stand out at anything is a Regular.</p>
      </Details>}
    </Frame>
  ))

  const highlights = r.highlights.filter(h => h.kind !== "unhinged")
  if (on("highlights") && highlights.length) {
    const ch = "The highlights"
    const order = [...new Set(ORDER.soft.flatMap((_, i) => moods.map(m => ORDER[m][i])))]
    // The maker's favourites first, then by mood.
    const hl = highlights.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || order.indexOf(a.kind) - order.indexOf(b.kind) || a.lines[0].at - b.lines[0].at)
    add(ch, "hl-intro", t => (
      <Frame theme={t}>
        <Kicker>Chapter · The highlights</Kicker>
        <h2 className="display mt-3 text-[clamp(2.4rem,11vw,3.8rem)] leading-[1.02]">Moments from the chat</h2>
        <Sub>Short exchanges from the selected dates, in the senders’ own words.</Sub>
      </Frame>
    ))
    for (const h of hl) add(ch, h.id, t => {
      const ex = { title: h.title, note: h.note, date: h.date, lines: h.lines.map(l => ({ sender: r.names[l.who], text: l.text, at: l.at, key: l.key, skipped: l.skipped })) }
      return <Frame theme={t} align="top"><ChatHeader ex={ex} kicker={h.pinned ? `★ A favourite · ${longDate(h.date)}` : undefined} /><Chat ex={ex} right={A} /></Frame>
    })
  }

  if (on("running") && r.running?.length) {
    const ch = "Recurring patterns"
    const runs = r.running.slice(0, 3)
    add(ch, "run-intro", t => (
      <Frame theme={t}>
        <Kicker>Chapter · Recurring patterns</Kicker>
        <h2 className="display mt-3 text-[clamp(2.4rem,11vw,3.8rem)] leading-[1.02]">What kept coming back</h2>
        <Sub>Phrases, familiar replies, and rituals found across the selected dates.</Sub>
      </Frame>
    ))
    for (const g of runs) add(ch, g.id, t => {
      const start = g.examples[0]
      const ex = start && { title: "First example found", date: start.day, lines: start.lines.map(l => ({ sender: r.names[l.who], text: l.text, at: l.at, key: l.key, skipped: l.skipped })) }
      const kind = g.kind === "phrase" ? "Recurring phrase" : g.kind === "ritual" ? "A recurring opener" : "Call and response"
      return (
        <Frame theme={t} align="top">
          <Kicker>{kind} · {fmt(g.days)} days</Kicker>
          <h2 className="display mt-3 text-[clamp(2.1rem,10vw,3.4rem)] leading-[1.02] [overflow-wrap:anywhere]">“{g.text}”{g.reply && <span className="block text-[0.7em] opacity-80">→ “{g.reply}”</span>}</h2>
          {(g.label || g.note) && <Rise delay={0.3}><p className="serif mt-3 text-[17px] italic leading-snug">{g.note || `The ${g.label!.replace(/^the /i, "")}.`}</p></Rise>}
          <Rise delay={0.5}><p className="num mt-3 text-sm font-bold opacity-80">{longDate(g.firstDay)} → {longDate(g.lastDay)} · {split(g.by)}</p></Rise>
          {ex && <><p className="kicker mb-2 mt-5 opacity-70">First example found · {longDate(ex.date)}</p><Chat ex={ex} right={A} delay={0.8} compact /></>}
        </Frame>
      )
    })
  }

  if (on("amebo") && r.amebo?.sessions && modes.some(m => m === "friends" || m === "besties" || m === "group")) {
    const am = r.amebo, ch = "Amebo"
    const bringer = top(am.starters)
    const runner = am.starters.map((x, i) => i).filter(i => i !== bringer).sort((a, b) => am.starters[b] - am.starters[a])[0]
    add(ch, "amebo", t => (
      <Frame theme={t}>
        <Kicker>Chapter · Amebo</Kicker>
        <Hero><span className="accent"><CountUp value={am.sessions} /></span></Hero>
        <Lead>times {group ? "the group" : "you two"} sat down and talked about other people.</Lead>
        <Rise delay={0.8}><p className="mt-4 text-[17px] font-bold leading-snug">{am.starters[bringer] === am.starters[runner] ? "Everyone brings the gist equally." : `${r.names[bringer]} usually brings the gist: ${fmt(am.starters[bringer])}${group ? `, then ${r.names[runner]} with ${fmt(am.starters[runner])}` : ` to ${fmt(am.starters[runner])}`}.`}</p></Rise>
        {am.busiest && <Sub delay={1}>Juiciest day: {longDate(am.busiest.day)}, {fmt(am.busiest.count)} texts of pure gist.</Sub>}
        <Details label="How we found the gist" title="How we found the gist">
          <p>A stretch of chat counts as amebo when, within a few minutes, it has at least two phrases like “did you hear”, “she said”, “guess what”, “apparently” or “the audacity”. “Brings the gist” is whoever said the first one.</p>
          <p className="text-sm opacity-70">{fmt(am.messages)} texts in total. These are patterns, not proof: some may just be news.</p>
        </Details>
      </Frame>
    ))
    for (const e of am.excerpts.slice(0, 3)) add(ch, e.id, t => {
      const ex = { title: e.about ? `The ${e.about.replace(/^the /i, "")} files` : "Fresh gist", note: e.about ? "Who it’s about was guessed by AI; the texts are real." : undefined, date: e.date, lines: e.lines.map(l => ({ sender: r.names[l.who], text: l.text, at: l.at, key: l.key, skipped: l.skipped })) }
      return <Frame theme={t} align="top"><ChatHeader ex={ex} kicker={`Amebo · ${longDate(e.date)}`} /><Chat ex={ex} right={A} /></Frame>
    })
  }

  if (on("awards") && r.awards.length) {
    const ch = "The awards"
    for (const a of r.awards) add(ch, `aw-${a.id}`, t => (
      <Frame theme={t}>
        <Award name={a.name} winner={r.names[a.who]} special={a.custom} pick="A personal pick">
          <p className="text-[17px] font-semibold leading-snug">{a.line}</p>
          {!a.custom && <p className="mt-2 text-sm opacity-70">{L.aw}.</p>}
        </Award>
      </Frame>
    ))
  }

  if (on("letter") && r.letter?.trim()) add("A letter", "letter", t => (
    <Frame theme={t === "t-plum" || t === "t-night" ? "t-cream" : t} align="top">
      <Kicker>A letter</Kicker>
      <div className="serif mt-5 space-y-4 text-[clamp(1.05rem,4.4vw,1.2rem)] leading-[1.6]">
        {r.letter!.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map((p, i) => (
          <Rise key={i} delay={0.4 + i * 1.1} y={8}><p className="whitespace-pre-line">{p}</p></Rise>
        ))}
      </div>
    </Frame>
  ))

  add("The end", "finale", (_t, api) => <Closing r={r} onReplay={api.replay} />)
  // The year on one card: the chat's personality, then the shareable card.
  const pz = persona(r)
  add("Your year on a card", "persona", t => (
    <Frame theme={t}>
      <Kicker>Chat personality</Kicker>
      <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">{group ? "If this group were a type, it would be…" : "If you two were a type, you’d be…"}</p>
      <Rise delay={1.2}><p className="mt-6 text-[clamp(3.5rem,18vw,6rem)] leading-none">{pz.emoji}</p></Rise>
      <Rise delay={1.4}><h2 className="display mt-3 text-[clamp(2.6rem,12vw,4.2rem)] leading-[1.02]">{pz.name}</h2></Rise>
      <Sub delay={1.8}>{pz.why}</Sub>
      <Rise delay={2.2} className="mt-6"><Details label="How we decided" title="How we decided">
        <p>We compare this chat’s habits (laughing, late nights, early mornings, long texts, quick replies, emojis, questions, texts a day{group ? ", debates" : ""}) with levels most chats rarely reach, and name it after the one that stands out most.</p>
      </Details></Rise>
    </Frame>
  ))
  add("Your year on a card", "card", t => (
    <Frame theme={t} align="top">
      <Kicker>Your year on one card</Kicker>
      <div className="mt-4"><SummaryCard r={r} /></div>
    </Frame>
  ))
  return slides
}

function Closing({ r, onReplay }: { r: Recap; onReplay: () => void }) {
  const reduce = useReducedMotion()
  const text = r.closing || defaultClosing(r.modes?.length ? r.modes : r.mode, r.names)
  const parts = text.match(/[^.!?]+[.!?]*/g)?.map(p => p.trim()).filter(Boolean) ?? [text]
  return (
    <Frame theme={COVER[r.style].bg}>
      <p className="sr-only">{text}</p>
      <div aria-hidden className="serif text-[clamp(1.8rem,8vw,2.7rem)] font-medium italic leading-[1.22]">
        {parts.map((w, i) => (
          <motion.span key={i} className="block" initial={{ opacity: 0, filter: reduce ? "none" : "blur(6px)" }} animate={{ opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: reduce ? 0.2 : 1.6, delay: reduce ? 0 : 0.6 + i * 2 }}>
            <span className={i === parts.length - 1 ? "accent" : ""}>{w}</span>
          </motion.span>
        ))}
      </div>
      <motion.div className="mt-10 flex flex-wrap gap-2.5" data-nodrag initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.6 + parts.length * 2, duration: 0.6 }}>
        <button type="button" onClick={onReplay} className="inline-flex items-center gap-2 rounded-full bg-[var(--fg)] px-5 py-3 text-sm font-extrabold text-[var(--bg)]"><RotateCcw size={16} /> Replay</button>
        <Link href="/make" className="soft inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-extrabold"><Sparkles size={16} /> Make your own</Link>
      </motion.div>
    </Frame>
  )
}

function RecapCover({ r, onBegin }: { r: Recap; onBegin: () => void }) {
  const reduce = useReducedMotion()
  const d = (t: number) => (reduce ? 0 : t)
  const c = COVER[r.style]
  const ease = [0.2, 0.7, 0.2, 1] as const
  return (
    <div className={`${c.bg} slide absolute inset-0 flex flex-col items-center justify-center overflow-hidden px-6 text-center`}>
      <svg className="pointer-events-none absolute left-1/2 top-1/2 w-[min(150vw,900px)] -translate-x-1/2 -translate-y-1/2" viewBox="-300 -140 600 280" aria-hidden>
        <motion.ellipse cx="0" cy="0" rx="270" ry="92" fill="none" stroke="currentColor" strokeWidth="1.2" transform="rotate(-14)"
          initial={{ pathLength: 0, opacity: 0.6 }} animate={{ pathLength: 1, opacity: 0.25 }}
          transition={{ pathLength: { duration: d(1.8), delay: d(1.3), ease: "easeInOut" }, opacity: { duration: d(1), delay: d(3.1) } }} />
      </svg>
      <p className={`kicker relative ${c.tag}`}>{r.names.length > 2 ? `Group chat · ${r.names.length} people` : r.title || wrappedTitle(r.modes?.length ? r.modes : [r.mode])}</p>
      <h1 className="display relative mt-4 text-[clamp(3rem,16vw,7.5rem)] leading-[1.02] [overflow-wrap:anywhere]">
        <span className="block overflow-hidden pb-[0.06em]"><motion.span className={`block ${r.names.length > 2 ? "text-[0.6em]" : ""}`} initial={{ y: reduce ? 0 : "105%" }} animate={{ y: 0 }} transition={{ delay: d(0.35), duration: d(0.9), ease }}>{r.names.length > 2 ? r.group || "Group Chat" : r.names[0]}</motion.span></span>
        <motion.span className={`serif block text-[0.45em] font-normal italic ${c.x}`} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: d(0.85), duration: d(0.5) }}>{r.names.length > 2 ? "Wrapped" : "×"}</motion.span>
        {r.names.length <= 2 && <span className="block overflow-hidden pb-[0.06em]"><motion.span className="block" initial={{ y: reduce ? 0 : "105%" }} animate={{ y: 0 }} transition={{ delay: d(1.05), duration: d(0.9), ease }}>{r.names[1]}</motion.span></span>}
      </h1>
      <motion.p className="relative mt-5 text-[15px] font-semibold tracking-wide opacity-80" initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ delay: d(2.4) }}>
        {longDate(r.range[0])} – {longDate(r.range[1])}
        {r.auto && <span className="mt-1 block text-xs font-bold opacity-80">Picked for you: {[r.auto.mode && modeLabel(r.modes?.length ? r.modes : [r.mode]), r.auto.mood && (r.moods?.length ? r.moods : [r.mood]).map(m => MOODS.find(x => x.id === m)?.label).join(" + ")].filter(Boolean).join(" · ")}</span>}
      </motion.p>
      <motion.div className="relative mt-9" initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d(3.2), duration: d(0.6), ease }}>
        <button type="button" onClick={onBegin} data-nodrag className={`rounded-full px-9 py-4 text-lg font-extrabold shadow-xl transition hover:scale-[1.03] ${c.button}`}>Begin Wrapped</button>
      </motion.div>
    </div>
  )
}

/** The real message, cut to the phrase around the slang word, with the word highlighted. */
function Phrase({ text, term }: { text: string; term: string }) {
  const p = phrase(text, term)
  if (!p) return <>{text.length > 90 ? text.slice(0, 88) + "…" : text}</>
  return <>{p.lead && "…"}{p.pre}<mark className="rounded bg-[var(--fg)] px-1 text-[var(--bg)]">{p.word}</mark>{p.post}{p.trail && "…"}</>
}

/** A group's ranking: everyone with at least one, biggest first (top 8). */
function Ranking({ names, values, unit }: { names: string[]; values: number[]; unit: string }) {
  const rows = values.map((v, i) => ({ name: names[i], v })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 8)
  const max = Math.max(1, ...rows.map(x => x.v))
  return (
    <ol className="mt-3 space-y-1.5" aria-label={`Ranking by ${unit}`}>
      {rows.map((x, i) => (
        <li key={x.name} className="text-[13px]">
          <div className="flex justify-between gap-2 font-bold"><span className="truncate">{i + 1}. {x.name}</span><span className="num shrink-0">{fmt(x.v)}</span></div>
          <div className="soft mt-0.5 h-1.5 overflow-hidden rounded-full"><div className="h-full rounded-full bg-[var(--fg)]" style={{ width: `${(x.v / max) * 100}%`, opacity: i ? 0.5 : 1 }} /></div>
        </li>
      ))}
    </ol>
  )
}
