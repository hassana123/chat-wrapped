"use client"
import type { ReactNode } from "react"
import { motion, useReducedMotion } from "framer-motion"
import type { Stats } from "@/lib/analyze"
import type { Person } from "@/lib/chat"
import { clock, fmt, hourLabel, longDate, monthName, shortDate, weekday, type Memory } from "@/lib/story"
import { Award, Chat, ChatHeader, Choice, CountUp, Details, Frame, HeadToHead, Kicker, Mask, Polaroid, Rise, Row } from "./ui"
import Letter from "./letter"
import Finale from "./finale"
import NumberMeme from "./meme"
import { timelineItems } from "@/lib/timeline"
import type { Recap } from "@/lib/generic"
import { persona } from "@/lib/persona"
import SummaryCard from "./summary-card"

export type Slide = { id: string; chapter: string; render: () => ReactNode }
export const CHAPTERS = ["Before we were us", "By the numbers", "How we talk", "The highlights", "The awards", "The timeline", "Our next chapter", "Our year on a card"]

export const Hero = ({ children }: { children: ReactNode }) => <p className="display mt-3 text-[clamp(4.2rem,22vw,8rem)] leading-[1.02]">{children}</p>
export const Lead = ({ children, delay = 0.5 }: { children: ReactNode; delay?: number }) => <Rise delay={delay}><p className="mt-3 text-[clamp(1.25rem,5.4vw,1.6rem)] font-bold leading-[1.25]">{children}</p></Rise>
export const Sub = ({ children, delay = 0.8 }: { children: ReactNode; delay?: number }) => <Rise delay={delay}><p className="serif mt-4 text-[17px] italic leading-relaxed opacity-85">{children}</p></Rise>

export function Bars({ items, highlight }: { items: { label: string; value: number; tag?: string }[]; highlight?: number }) {
  const reduce = useReducedMotion()
  const max = Math.max(...items.map(i => i.value))
  return (
    <div className="mt-6 flex h-44 items-end gap-3" role="img" aria-label={items.map(i => `${i.label}: ${i.value}`).join(", ")}>
      {items.map((it, i) => (
        <div key={it.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="num text-sm font-extrabold">{fmt(it.value)}</span>
          <motion.div className={`w-full rounded-t-xl ${i === highlight ? "bg-[var(--fg)]" : "bg-[var(--fg)]/30"}`}
            initial={{ height: 0 }} animate={{ height: `${(it.value / max) * 100}%` }} transition={{ duration: reduce ? 0 : 0.9, delay: reduce ? 0 : 0.4 + i * 0.12, ease: [0.2, 0.7, 0.2, 1] }} />
          <span className="text-center text-[11px] font-bold leading-tight opacity-75">{it.label}</span>
        </div>
      ))}
    </div>
  )
}

export function Clock({ hours, peak }: { hours: number[]; peak: number }) {
  const reduce = useReducedMotion()
  const max = Math.max(...hours)
  return (
    <svg viewBox="-110 -110 220 220" className="mx-auto mt-4 w-[min(70vw,250px)]" role="img" aria-label={`Texts per hour; the peak is ${hourLabel(peak)}`}>
      <circle r="34" fill="none" stroke="currentColor" strokeOpacity=".15" />
      {hours.map((v, h) => {
        const a = (h / 24) * Math.PI * 2 - Math.PI / 2, len = 10 + (v / max) * 62
        return <motion.line key={h} x1={Math.cos(a) * 38} y1={Math.sin(a) * 38} x2={Math.cos(a) * (38 + len)} y2={Math.sin(a) * (38 + len)}
          stroke={h === peak ? "var(--accent)" : "currentColor"} strokeOpacity={h === peak ? 1 : 0.55} strokeWidth="7" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 0.6, delay: reduce ? 0 : 0.3 + h * 0.025 }} />
      })}
      {[0, 6, 12, 18].map(h => <text key={h} x={Math.cos((h / 24) * Math.PI * 2 - Math.PI / 2) * 24} y={Math.sin((h / 24) * Math.PI * 2 - Math.PI / 2) * 24 + 4} fontSize="10" fontWeight="700" textAnchor="middle" fill="currentColor" opacity=".6">{h === 0 ? "12a" : h === 12 ? "12p" : h < 12 ? `${h}a` : `${h - 12}p`}</text>)}
    </svg>
  )
}

export function buildSlides(s: Stats, memories: Memory[], actions: { replay: () => void; recap?: Recap | null }): Slide[] {
  const r = s.relationship, p = s.prequel, x = s.exchanges
  const slides: Slide[] = []
  const add = (chapter: number, id: string, render: () => ReactNode, when = true) => { if (when) slides.push({ id, chapter: CHAPTERS[chapter], render }) }

  /* ---------- 1. Before we were us ---------- */
  add(0, "prequel", () => (
    <Frame theme="t-plum">
      <Kicker>Chapter 1 · Before we were us</Kicker>
      <h1 className="display mt-3 text-[clamp(1.9rem,8.6vw,2.8rem)] leading-[1.06]"><Mask delay={0.15}>It started with</Mask> <Mask delay={0.3}>a picture on a</Mask> <Mask delay={0.45}><span className="accent">WhatsApp status.</span></Mask></h1>
      <div className="mt-6"><NumberMeme delay={0.7} /></div>
      <Rise delay={5}><p className="serif mt-5 text-center text-[15px] italic opacity-80">Based on a true story. Exhibit A is on the next page.</p></Rise>
    </Frame>
  ))
  add(0, "origin", () => (
    <Frame theme="t-cream" align="top">
      <ChatHeader ex={x.origin} kicker={`${longDate(x.origin.date)} · where the saved chat begins`} />
      <Chat ex={x.origin} delay={0.5} />
    </Frame>
  ), !!x.origin)
  add(0, "prequel-volume", () => (
    <Frame theme="t-gold">
      <Kicker>{shortDate(p.from)} – {shortDate(p.to)}</Kicker>
      <Hero><CountUp value={p.texts} /></Hero>
      <Lead>texts before you were even together.</Lead>
      <Sub>{p.calendarDays} days. About {p.perDay} a day. Not one day without a text.</Sub>
      <Details title="The talking stage, month by month">
        {p.months.map(m => <Row key={m.month} label={monthName(m.month)} note={m.days < 28 ? `${m.days} days in the export` : undefined} a={fmt(m.count)} b={`${Math.round(m.count / m.days)}/day`} />)}
        <p className="text-sm opacity-70">The export starts on {longDate(p.from)}, when Hassana changed phones (“Alll my chats gone”). Anything earlier wasn’t saved, so it isn’t counted.</p>
      </Details>
    </Frame>
  ))
  add(0, "busiest-guess", () => (
    <Frame theme="t-coral">
      <Kicker>Guess</Kicker>
      <Choice question={<>Your busiest day ever. Before or after you became official?</>} options={["Before", "After"]}
        answer={s.busiestEver.day < "2025-09-10" ? "Before" : "After"} reveal={
          <div>
            <p className="display text-[clamp(2.6rem,12vw,4rem)] leading-[1.05]"><CountUp value={s.busiestEver.count} delay={0} duration={1} /> texts</p>
            <p className="mt-2 text-lg font-bold leading-snug">on {weekday(s.busiestEver.day)}, {longDate(s.busiestEver.day)}{s.busiestEver.day < "2025-09-10" ? `, ${Math.round((Date.parse("2025-09-10") - Date.parse(s.busiestEver.day)) / 864e5)} days before it was official` : ""}.</p>
            <p className="serif mt-3 italic opacity-85">Busiest day as a couple: {longDate(r.busiestDay.day)}, with {fmt(r.busiestDay.count)}.</p>
          </div>
        } />
    </Frame>
  ))
  {
    const daily = p.months.map(m => ({ label: monthName(m.month, "short").replace(" 2025", ""), value: Math.round(m.count / m.days) }))
    const lastPerDay = Math.round(p.lastStretch.texts / p.lastStretch.days)
    add(0, "evolution", () => (
      <Frame theme="t-lilac">
        <Kicker>How the talking stage evolved</Kicker>
        <h2 className="display mt-3 text-[clamp(2.2rem,10vw,3.2rem)] leading-[1.05]">It kept getting louder.</h2>
        <Bars items={daily} highlight={daily.length - 1} />
        <Lead delay={1.2}>The {p.lastStretch.days} days before “yes” averaged <span className="num">{fmt(lastPerDay)}</span> texts a day.</Lead>
        <p className="mt-2 text-sm opacity-70">Texts per day. June counts from the 28th; September stops on the 9th.</p>
      </Frame>
    ))
  }
  add(0, "yes", () => (
    <Frame theme="t-coral" align="top">
      <Kicker>{longDate("2025-09-10")}</Kicker>
      <h2 className="display mt-2 text-[clamp(3.2rem,16vw,5.5rem)] leading-[1]"><Mask delay={0.1}>Official.</Mask></h2>
      <div className="mt-5"><Chat ex={x.yes} delay={0.7} /></div>
    </Frame>
  ), !!x.yes)
  add(0, "status", () => (
    <Frame theme="t-plum" align="top">
      <ChatHeader ex={x.status} kicker="Same night · the WhatsApp status, revisited" />
      <Chat ex={x.status} delay={0.5} />
    </Frame>
  ), !!x.status)
  add(0, "girlfriend", () => (
    <Frame theme="t-lilac" align="top">
      <ChatHeader ex={x.girlfriend} kicker={`Same night · ${clock(x.girlfriend.lines[0].at)}`} />
      <Chat ex={x.girlfriend} delay={0.5} />
    </Frame>
  ), !!x.girlfriend)

  /* ---------- 2. By the numbers ---------- */
  add(1, "total", () => (
    <Frame theme="t-plum">
      <Kicker>Chapter 2 · By the numbers</Kicker>
      <Hero><span className="accent"><CountUp value={r.texts} /></span></Hero>
      <Lead>texts as a couple.</Lead>
      <Sub>From {longDate(r.from)} to {longDate(r.to)}. About {r.perDay} a day.</Sub>
      <Details label="How we counted" title="How we counted">
        <p>Every number comes from <b>{s.source.file}</b>, read on this device. Only texts between Hassana and Assad count.</p>
        <Row label="Records in the export" a={fmt(s.source.records)} />
        <Row label="Media (photos, videos, voice notes, stickers, GIFs, documents)" note="Removed with any caption attached" a={fmt(s.source.excluded.media)} />
        <Row label="Album headers" a={fmt(s.source.excluded.attachment)} />
        <Row label="Calls" a={fmt(s.source.excluded.call)} />
        <Row label="Deleted messages" a={fmt(s.source.excluded.deleted)} />
        <Row label="WhatsApp notices" a={fmt(s.source.excluded.system)} />
        <Row label="Texts kept" a={fmt(s.source.texts)} note={`Prequel ${fmt(p.texts)} · Relationship ${fmt(r.texts)}`} />
        <p className="text-sm opacity-70">Prequel: {longDate(p.from)} – {longDate(p.to)}. Relationship: {longDate(r.from)} – {longDate(r.to)}, inclusive. Times are as printed in the export. Repeated texts are kept: they were really sent twice.</p>
      </Details>
    </Frame>
  ))
  add(1, "streak", () => (
    <Frame theme="t-mint">
      <Kicker>Longest streak</Kicker>
      <Hero><CountUp value={r.streak.length} duration={1.2} /><span className="opacity-40">/{r.calendarDays}</span></Hero>
      <Lead>days as a couple. Not a single one without a text.</Lead>
      <Sub>Count the talking stage too and it’s {fmt(s.archive.streak.length)} days in a row: every day this chat has existed.</Sub>
    </Frame>
  ))
  add(1, "who-more", () => (
    <Frame theme="t-lilac">
      <Kicker>Guess</Kicker>
      <HeadToHead question="Who sent more texts?" values={r.byPerson} unit="texts" reveal={() => (
        <div>
          <p className="text-lg font-bold leading-snug">Hassana, by {fmt(Math.abs(r.byPerson.Hassana - r.byPerson.Assad))}.</p>
          <p className="serif mt-2 text-[17px] italic leading-relaxed">But Assad wrote more words: <span className="num not-italic font-bold">{fmt(r.words.Assad)}</span> to her <span className="num not-italic font-bold">{fmt(r.words.Hassana)}</span>. She sends more texts; his are longer.</p>
        </div>
      )} />
    </Frame>
  ))
  add(1, "hour", () => (
    <Frame theme="t-night">
      <Kicker>Your favourite hour</Kicker>
      <h2 className="display mt-3 text-[clamp(3.4rem,17vw,6rem)] leading-[1.02]"><Mask delay={0.1}>{hourLabel(r.peakHour.hour)}</Mask></h2>
      <Clock hours={r.hours} peak={r.peakHour.hour} />
      <Lead delay={1}><span className="num">{fmt(r.peakHour.count)}</span> texts between {hourLabel(r.peakHour.hour)} and {hourLabel((r.peakHour.hour + 1) % 24)}.</Lead>
      <Details title="When you talk">
        {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <Row key={d} label={d} a={fmt(r.weekdays[i])} />)}
        <p className="text-sm opacity-70">Busiest day as a couple: {weekday(r.busiestDay.day)}, {longDate(r.busiestDay.day)}, with {fmt(r.busiestDay.count)} texts.</p>
      </Details>
    </Frame>
  ))
  add(1, "night", () => (
    <Frame theme="t-plum">
      <Kicker>Guess · midnight to 4 AM</Kicker>
      <HeadToHead question="Who’s still texting after midnight?" values={r.night} unit="texts" reveal={() => (
        <div>
          <p className="text-lg font-bold leading-snug">Assad works the night shift.</p>
          <p className="serif mt-2 text-[17px] italic leading-relaxed">And between 5 and 7 AM? Hassana, <span className="num not-italic font-bold">{fmt(r.early.Hassana)}</span> to <span className="num not-italic font-bold">{fmt(r.early.Assad)}</span>. One of you closes the chat, the other opens it.</p>
        </div>
      )} />
    </Frame>
  ))

  /* ---------- 3. How we talk ---------- */
  {
    const [top, second] = s.emojis
    const order = [second.emoji, ...s.emojis.slice(2, 7).map(e => e.emoji)].slice(0, 4).sort()
    add(2, "emoji", () => (
      <Frame theme="t-gold">
        <Kicker>Chapter 3 · How we talk</Kicker>
        <Rise delay={0.1}><p className="mt-3 text-lg font-bold">#1 is {top.emoji}, sent {fmt(top.count)} times. No surprise there.</p></Rise>
        <div className="mt-4">
          <Choice delay={0.3} question="Which emoji came second?" options={order} answer={second.emoji} reveal={
            <ol className="space-y-1.5">
              {s.emojis.slice(0, 5).map((e, i) => (
                <li key={e.emoji} className="flex items-center gap-3 text-[15px]">
                  <span className="num w-5 font-bold opacity-60">{i + 1}</span><span className="text-2xl">{e.emoji}</span>
                  <span className="num font-bold">{fmt(e.count)}</span>
                  <span className="opacity-70">{e.Hassana === 0 ? "all Assad" : e.Assad === 0 ? "all Hassana" : `${Math.round((e.Assad / e.count) * 100)}% Assad`}</span>
                </li>
              ))}
            </ol>
          } />
        </div>
      </Frame>
    ))
  }
  add(2, "rich-kid", () => (
    <Frame theme="t-lilac" align="top">
      <Kicker>Nickname · “rich kid”</Kicker>
      <h2 className="display mt-2 text-[clamp(2.4rem,11vw,3.6rem)] leading-[1.04]"><CountUp value={s.nicknames.richKid.Hassana + s.nicknames.richKid.Assad} /> rich kids</h2>
      <Lead delay={0.4}>Hassana {fmt(s.nicknames.richKid.Hassana)}, Assad {fmt(s.nicknames.richKid.Assad)}. You both think the other one is the rich kid.</Lead>
      <div className="mt-5"><Chat ex={x["rich-kid"]} delay={1} compact /></div>
    </Frame>
  ), !!x["rich-kid"])
  add(2, "old", () => (
    <Frame theme="t-gold" align="top">
      <Kicker>The Old Joke</Kicker>
      <h2 className="display mt-2 text-[clamp(2.4rem,11vw,3.6rem)] leading-[1.04]"><CountUp value={s.nicknames.old.Hassana} /> times</h2>
      <Lead delay={0.4}>Hassana called Assad old: old man, old age, oldie, “Ancient of days”…</Lead>
      <div className="mt-5"><Chat ex={x.old} delay={1} compact /></div>
    </Frame>
  ), !!x.old)
  add(2, "signatures", () => (
    <Frame theme="t-mint">
      <Kicker>Words that belong to one of you</Kicker>
      <div className="mt-4 space-y-5">
        {s.signatures.map((w, i) => (
          <Rise key={w.label} delay={0.2 + i * 0.25}>
            <p className="display text-[clamp(2.2rem,10vw,3.2rem)] leading-[1.05]">“{w.label}”</p>
            <p className="mt-1 text-[15px] font-bold">{w.owner} <span className="num">{fmt(w.count)}</span> · {w.owner === "Hassana" ? "Assad" : "Hassana"} <span className="num">{fmt(w.other)}</span></p>
          </Rise>
        ))}
      </div>
      <p className="mt-6 text-sm opacity-70">Texts using each expression, whole archive. “Okay” counts texts that open with it.</p>
    </Frame>
  ))

  /* ---------- Habits: who does what, counted from the texts ---------- */
  {
    const h = s.habits
    const other = (p: Person): Person => (p === "Hassana" ? "Assad" : "Hassana")
    const lead = (v: Record<Person, number>): Person => (v.Hassana >= v.Assad ? "Hassana" : "Assad")
    const vs = (v: Record<Person, number>) => <><span className="num font-bold">{fmt(v.Hassana)}</span> to <span className="num font-bold">{fmt(v.Assad)}</span></>
    const sorryLead = lead(h.sorry.all), apologyLead = lead(h.sorry.apology)
    add(2, "sorry", () => (
      <Frame theme="t-coral">
        <Kicker>Guess · the s-word</Kicker>
        <HeadToHead question="Who says “sorry” more?" values={h.sorry.all} unit="sorrys" reveal={() => (
          <div>
            <p className="text-lg font-bold leading-snug">{sorryLead}, {fmt(h.sorry.all[sorryLead])} to {fmt(h.sorry.all[other(sorryLead)])}.</p>
            {apologyLead !== sorryLead ? (
              <p className="serif mt-2 text-[17px] italic leading-snug">Plot twist: <span className="not-italic font-bold">{fmt(h.sorry.sympathy[sorryLead])}</span> are “eyya sorry”. Real apologies? {apologyLead}, <span className="not-italic font-bold">{fmt(h.sorry.apology[apologyLead])}</span> to <span className="not-italic font-bold">{fmt(h.sorry.apology[sorryLead])}</span>.</p>
            ) : (
              <p className="serif mt-2 text-[17px] italic leading-relaxed">And the real apologies (“my bad”, “I am sorry”)? Still {apologyLead}: {vs(h.sorry.apology)}.</p>
            )}
          </div>
        )} />
      </Frame>
    ))
    const checkLead = lead({ Hassana: h.checkIns.Hassana, Assad: h.checkIns.Assad })
    add(2, "check-ins", () => (
      <Frame theme="t-mint">
        <Kicker>Guess · the welfare check</Kicker>
        <HeadToHead question="Who checks in more?" values={{ Hassana: h.checkIns.Hassana, Assad: h.checkIns.Assad }} unit="check-ins" reveal={() => (
          <div>
            <p className="text-lg font-bold leading-snug">{checkLead}, the official Check-In Officer.</p>
            <p className="serif mt-1 text-[17px] italic leading-snug">“Have you eaten?” alone: {vs(h.eaten)}.</p>
          </div>
        )} />
        <Details title="Every check-in">
          {([["“Have you eaten?”", h.eaten], ["“Are you home?” / “Get home safe”", h.home], ["“How was your day?”", h.day], ["“What are you doing?” / “wyd”", h.doing]] as const).map(([label, v]) => <Row key={label} label={label} a={fmt(v.Hassana)} b={fmt(v.Assad)} />)}
          <p className="text-sm opacity-70">Hassana · Assad. Texts that ask it, from {longDate(r.from)}.</p>
        </Details>
      </Frame>
    ))
    const opener = lead(h.firstOfDay), closer = lead(h.lastOfDay)
    add(2, "open-close", () => (
      <Frame theme="t-night">
        <Kicker>Every day, {fmt(h.days)} days</Kicker>
        <h2 className="display mt-3 text-[clamp(1.9rem,8.5vw,2.8rem)] leading-[1.05]">{opener === closer ? `${opener} opens and closes the chat.` : `${opener} opens the chat. ${closer} closes it.`}</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Rise delay={0.4}><div className="soft rounded-2xl p-3.5"><p className="text-xs font-bold uppercase tracking-wide opacity-70">First text of the day</p><p className="mt-1 text-2xl font-extrabold">{opener}</p><p className="num text-sm font-bold">{fmt(h.firstOfDay[opener])} days</p></div></Rise>
          <Rise delay={0.6}><div className="soft rounded-2xl p-3.5"><p className="text-xs font-bold uppercase tracking-wide opacity-70">Last text of the night</p><p className="mt-1 text-2xl font-extrabold">{closer}</p><p className="num text-sm font-bold">{fmt(h.lastOfDay[closer])} days</p></div></Rise>
        </div>
        <Rise delay={0.9}><p className="mt-4 text-[15px] font-bold leading-snug">“Good morning”: H {fmt(h.goodMorning.Hassana)} · A {fmt(h.goodMorning.Assad)}<br />“Good night”: H {fmt(h.goodNight.Hassana)} · A {fmt(h.goodNight.Assad)}</p></Rise>
        <p className="mt-3 text-xs opacity-70">Days run 4 AM to 4 AM, so a 1 AM goodnight counts for the night before.</p>
      </Frame>
    ))
    const fast = h.replyMedian.Hassana <= h.replyMedian.Assad ? "Hassana" : "Assad"
    const dur = (ms: number) => { const sec = Math.round(ms / 1000); return sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)} min ${sec % 60 ? `${sec % 60} s` : ""}`.trim() }
    add(2, "reply-speed", () => (
      <Frame theme="t-lilac">
        <Kicker>Reply speed</Kicker>
        <h2 className="display mt-3 text-[clamp(2.2rem,10vw,3.4rem)] leading-[1.04]">{fast} replies faster.</h2>
        <div className="mt-6 space-y-3">
          {(["Hassana", "Assad"] as Person[]).map((p, i) => (
            <Rise key={p} delay={0.4 + i * 0.2}>
              <div className="soft flex items-baseline justify-between gap-3 rounded-2xl px-4 py-3">
                <span className="text-lg font-extrabold">{p}</span>
                <span className="num text-right"><span className="text-2xl font-extrabold">{dur(h.replyMedian[p])}</span><span className="block text-xs font-bold opacity-70">{h.replyUnderMinute[p]}% within a minute</span></span>
              </div>
            </Rise>
          ))}
        </div>
        <Sub delay={1}>The typical wait for a reply, counting every time one of you answered the other within 6 hours.</Sub>
      </Frame>
    ))
    const little: [string, Record<Person, number>][] = [["“Thank you”", h.thanks], ["“I miss you”", h.missYou], ["“I told you”", h.toldYou], ["“Jealous”", h.jealous], ["“I’m hungry”", h.hungry], ["“I’m tired”", h.tired]]
    add(2, "little-things", () => (
      <Frame theme="t-gold">
        <Kicker>The little things</Kicker>
        <h2 className="display mt-3 text-[clamp(2rem,9vw,3rem)] leading-[1.04]">Who says it more?</h2>
        <div className="mt-5 grid grid-cols-2 gap-2">
          {little.map(([label, v], i) => {
            const w = lead(v), tie = Math.abs(v.Hassana - v.Assad) <= Math.max(2, (v.Hassana + v.Assad) * 0.06)
            return (
              <Rise key={label} delay={0.3 + i * 0.12}>
                <div className="soft h-full rounded-2xl px-3 py-2.5">
                  <p className="text-[16px] font-extrabold leading-tight">{label}</p>
                  <p className="mt-1 text-sm font-bold">{tie ? "Neck and neck" : w}</p>
                  <p className="num text-xs opacity-70">H {fmt(v.Hassana)} · A {fmt(v.Assad)}</p>
                </div>
              </Rise>
            )
          })}
        </div>
        <p className="mt-4 text-sm opacity-70">Texts that say it, from {longDate(r.from)}.</p>
      </Frame>
    ))
    if (h.longest) {
      const L = h.longest
      add(2, "longest", () => (
        <Frame theme="t-plum">
          <Kicker>The longest text</Kicker>
          <Hero><span className="accent"><CountUp value={L.words} /></span></Hero>
          <Lead>words, in one single text.</Lead>
          <Sub>Sent by {L.sender} on {weekday(L.day)}, {longDate(L.day)}. Some things don’t fit in a voice note.</Sub>
        </Frame>
      ))
    }
  }

  /* ---------- 4. The highlights ---------- */
  const chatSlide = (id: string, theme: string, kicker: string, extra?: ReactNode) =>
    add(3, id, () => (
      <Frame theme={theme} align="top">
        <ChatHeader ex={x[id]} kicker={kicker} />
        <Chat ex={x[id]} delay={0.5} />
        {extra}
      </Frame>
    ), !!x[id])
  chatSlide("seven-years", "t-coral", `Chapter 4 · The highlights · ${longDate(x["seven-years"]?.date ?? "2026-04-10")}`)
  chatSlide("patient-dog", "t-gold", `Funny · ${longDate(x["patient-dog"]?.date ?? "2025-08-27")}`)
  chatSlide("monthiversary", "t-lilac", `Romantic · ${longDate(x.monthiversary?.date ?? "2025-10-10")}`)
  chatSlide("birthday", "t-cream", s.firstILoveYou?.day === x.birthday?.date ? `Romantic · the first “I love you” in the chat` : `Romantic · ${longDate("2025-11-24")}`)
  chatSlide("disclaimer", "t-coral", `Romantic, technically · ${longDate(x.disclaimer?.date ?? "2026-07-22")}`,
    <Rise delay={2.4}><p className="mt-6 text-[17px] font-bold leading-snug">“Love you” texts: <span className="num">{fmt(s.loveYou.before)}</span> before the disclaimer, <span className="num">{fmt(s.loveYou.after)}</span> after it. The notice was accurate.</p></Rise>)
  chatSlide("breathe", "t-night", `Unhinged · ${longDate(x.breathe?.date ?? "2025-09-01")}`)
  chatSlide("court", "t-mint", `Unhinged · ${longDate(x.court?.date ?? "2025-11-30")}`)

  /* ---------- 5. The awards ---------- */
  add(4, "award-double", () => (
    <Frame theme="t-gold">
      <Award name="The Double-Text Champion" winner="Hassana">
        <p className="text-lg font-bold leading-snug"><span className="num">{fmt(r.doubleTexts.Hassana)}</span> follow-ups to her own unanswered text, 30+ minutes later. Assad: <span className="num">{fmt(r.doubleTexts.Assad)}</span>.</p>
        <p className="serif mt-2 italic opacity-85">She also restarted the chat after a quiet spell (6+ hours) {fmt(r.starters.Hassana)} times to his {fmt(r.starters.Assad)}.</p>
      </Award>
    </Frame>
  ))
  add(4, "award-questions", () => (
    <Frame theme="t-lilac">
      <Award name="Chief Question Officer" winner="Assad">
        <p className="text-lg font-bold leading-snug"><span className="num">{fmt(r.questions.Assad)}</span> texts with a question mark. Hassana: <span className="num">{fmt(r.questions.Hassana)}</span>.</p>
        <p className="serif mt-2 italic opacity-85">Almost three to one. He really wants to know.</p>
      </Award>
    </Frame>
  ))
  add(4, "award-tomato", () => (
    <Frame theme="t-cream">
      <Award name="Head of the Tomato Department 🍅" winner="Assad">
        <p className="text-lg font-bold leading-snug"><span className="num">{fmt(s.tomatoes.Assad)}</span> tomatoes thrown. Hassana: <span className="num">{fmt(s.tomatoes.Hassana)}</span>.</p>
        {s.tomatoFirst && s.tomatoPeak && <p className="serif mt-2 italic opacity-85">First thrown on {longDate(s.tomatoFirst.day)}. Peak season: {monthName(s.tomatoPeak.month)}, {fmt(s.tomatoPeak.count)} tomatoes in one month.</p>}
      </Award>
    </Frame>
  ))
  add(4, "award-comedian", () => {
    const perLaugh = (who: "Hassana" | "Assad") => (s.laughs[who] / s.laughMessages[who]).toFixed(1)
    return (
      <Frame theme="t-coral">
        <Award special name="The Certified Unfunny Comedian" winner="Assad">
          <p className="text-lg font-bold leading-snug">Hassana told him he wasn’t funny <span className="num">{fmt(s.notFunny.Hassana)}</span> times. He replied with <span className="num">{fmt(s.laughs.Assad)}</span> 😂 anyway.</p>
          <p className="serif mt-2 italic opacity-90">He laughs in threes: {perLaugh("Assad")} 😂 per laughing text. Hassana: {perLaugh("Hassana")}. His jokes are usually unfunny. That’s part of the charm.</p>
          {x.unfunny && (
            <Details label="See the evidence" title={`${x.unfunny.title} · ${longDate(x.unfunny.date)}`}>
              <div className="t-cream"><Chat ex={x.unfunny} delay={0.2} /></div>
            </Details>
          )}
        </Award>
      </Frame>
    )
  })

  /* ---------- 6. The timeline ---------- */
  add(5, "timeline", () => <Timeline s={s} memories={memories} />)
  {
    const picks = memories.filter(m => m.photos.length || m.videos.length).slice(0, 4)
    add(5, "scrapbook", () => (
      <Frame theme="t-plum" wide>
        <Kicker>From the scrapbook</Kicker>
        <h2 className="display mt-2 text-[clamp(2.2rem,10vw,3.2rem)] leading-[1.05]">Dates, mostly.</h2>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6">
          {picks.map((m, i) => <Polaroid key={m.id} src={m.photos[0]} video={i === 0 ? m.videos[0] : undefined} tilt={[-4, 3, 2, -3][i % 4]} delay={0.3 + i * 0.25} caption={`${m.title.replace(/\s*\p{Extended_Pictographic}+\s*/gu, " ").trim()} · ${shortDate(m.date)}`} />)}
        </div>
      </Frame>
    ), picks.length > 1)
  }

  /* ---------- 7. Our next chapter ---------- */
  add(6, "today", () => (
    <Frame theme="t-night" align="top">
      <ChatHeader ex={x.today} kicker="Chapter 7 · Our next chapter" />
      <Chat ex={x.today} delay={0.6} />
    </Frame>
  ), !!x.today)
  add(6, "letter", () => <Letter />)
  add(6, "finale", () => <Finale stats={s} memories={memories} onReplay={actions.replay} />)
  // Our year on a card: our chat personality and the cards to save or share.
  const rc = actions.recap
  if (rc) {
    const pz = persona(rc)
    add(7, "persona", () => (
      <Frame theme="t-plum">
        <Kicker>Chat personality</Kicker>
        <p className="mt-3 text-[clamp(1.4rem,6vw,1.9rem)] font-bold leading-tight">If you two were a type, you’d be…</p>
        <Rise delay={1.2}><p className="mt-6 text-[clamp(3.5rem,18vw,6rem)] leading-none">{pz.emoji}</p></Rise>
        <Rise delay={1.4}><h2 className="display mt-3 text-[clamp(2.6rem,12vw,4.2rem)] leading-[1.02]">{pz.name}</h2></Rise>
        <Sub delay={1.8}>{pz.why}</Sub>
      </Frame>
    ))
    add(7, "card", () => (
      <Frame theme="t-plum" align="top">
        <Kicker>Our year on one card</Kicker>
        <div className="mt-4"><SummaryCard r={rc} /></div>
      </Frame>
    ))
  }
  return slides
}

function Timeline({ s, memories }: { s: Stats; memories: Memory[] }) {
  const items = timelineItems(s, memories)
  return (
    <Frame theme="t-cream" align="top">
      <Kicker>Chapter 6 · The timeline</Kicker>
      <h2 className="display mt-2 text-[clamp(2.2rem,10vw,3.2rem)] leading-[1.05]">Fifteen months, give or take a prequel.</h2>
      <div role="list" className="relative mt-6 space-y-5 border-l-2 border-plum/20 pl-5">
        {items.map((it, i) => (
          <Rise key={it.date + it.title} delay={0.2 + Math.min(i, 8) * 0.08}>
            <div role="listitem" className="relative">
              <span className={`absolute -left-[27px] top-1.5 size-3 rounded-full ${it.src === "Memory" ? "bg-coral" : "bg-plum"}`} aria-hidden />
              <p className="kicker opacity-70">{longDate(it.date)} · {it.src === "Memory" ? "Saved memory" : "From the chat"}</p>
              <div className="mt-1 flex gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] font-extrabold leading-snug">{it.title}</p>
                  {it.detail && <p className="serif mt-0.5 text-[14px] italic leading-snug opacity-80">{it.detail}</p>}
                </div>
                {it.photo && <img src={it.photo} alt="" loading="lazy" className="size-16 shrink-0 rotate-2 rounded-md object-cover shadow-md" />}
              </div>
            </div>
          </Rise>
        ))}
      </div>
    </Frame>
  )
}
