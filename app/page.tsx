import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, BarChart3, Download, FileUp, Laugh, MessagesSquare, Share2, ShieldCheck, Sparkles, Trophy, Users, WandSparkles } from "lucide-react"
import { CardPreview, PhoneReel } from "./landing/preview"

const title = "Wrapped Studio · turn any chat into a Wrapped"
const description = "Turn any chat into a Wrapped: WhatsApp, Instagram, Messenger, Telegram, Discord, Snapchat, LINE or SMS. Your stats, topics, best moments, awards and shareable cards, made from your own messages. Read on your device."
// The public home page: unlike /ours and shared Wrappeds (/w), it can be found by search engines.
export const metadata: Metadata = {
  title, description,
  robots: { index: true, follow: true },
  referrer: "no-referrer",
  openGraph: { title, description, type: "website", siteName: "Wrapped Studio" },
  twitter: { card: "summary", title, description },
}

const FEATURES = [
  { icon: BarChart3, title: "The numbers", text: "Texts, streaks, busiest day, late nights, who starts the chat, who replies first. All counted from your messages." },
  { icon: Laugh, title: "The moments", text: "Funny, sweet and unhinged exchanges, kept in the right order so the replies belong to the right question." },
  { icon: MessagesSquare, title: "What you talk about", text: "Food, work, plans, football: the topics your chat keeps coming back to, with the words that make it yours." },
  { icon: Users, title: "Group chats", text: "Biggest debates and banter, the funniest member, the best duo, and a cast of characters: the class clown, the senator, the night owl." },
  { icon: Trophy, title: "Awards", text: "Main Character, Double Text Champion, Conversation Starter. Each one comes with the count that earned it." },
  { icon: Share2, title: "Cards you can save", text: "A one-image summary in three layouts, plus head-to-head and records cards. Save a PNG or share it straight from your phone." },
]

const STEPS = [
  { icon: FileUp, title: "Export your chat", text: "In WhatsApp: open the chat, tap its name, Export chat, Without media. Other apps are covered on the next page." },
  { icon: WandSparkles, title: "Add it and pick a vibe", text: "Drop the file in. Choose who’s in it, the dates and the mood, or let the app decide." },
  { icon: Sparkles, title: "Watch your Wrapped", text: "Preview it, remove anything you’d rather not show, then play it or get a link to share." },
]

const APPS = ["WhatsApp", "Instagram", "Messenger", "Telegram", "Discord", "Snapchat", "LINE", "SMS"]

const FAQ = [
  ["Is my chat uploaded?", "No. The file is read in your browser and the numbers are counted there. Only a small sample of words and short exchanges is sent to an AI service, with names replaced by P1, P2…, to name habits and double-check highlights. The numbers and quotes always come from your chat."],
  ["What about the link I share?", "Your Wrapped is encrypted before it’s saved, and the link expires 24 hours after you create it."],
  ["Does it work for group chats?", "Yes. Groups get their own chapters: biggest conversations, group dynamics and a cast of characters, instead of the pair-only sweet moments."],
  ["Does it work in other languages?", "It handles English, Pidgin, Yoruba, French, Spanish, Hinglish and more. If your chat is mostly in a language the word lists don’t cover well, it tells you that laughs and highlights may be undercounted."],
  ["Can I change what it picked?", "Yes. Remove or swap a moment, pin one you like, search for a moment you remember and add it."],
]

const Cta = ({ children = "Make your Wrapped" }: { children?: string }) => (
  <Link href="/make" className="inline-flex items-center gap-2 rounded-full bg-coral px-7 py-4 text-base font-extrabold text-plum shadow-lg transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
    {children} <ArrowRight size={18} aria-hidden />
  </Link>
)

export default function Page() {
  return (
    <main className="bg-plum text-cream">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="display text-xl">Wrapped<span className="text-coral">.</span>Studio</span>
        <nav className="flex items-center gap-5 text-sm font-bold" aria-label="Page">
          <a href="#how" className="hidden opacity-80 hover:opacity-100 sm:inline">How it works</a>
          <a href="#privacy" className="hidden opacity-80 hover:opacity-100 sm:inline">Privacy</a>
          <Link href="/make" className="rounded-full bg-cream px-4 py-2 text-plum">Make yours</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1.1fr_.9fr]">
        <div>
          <p className="kicker text-gold">Your chat, wrapped</p>
          <h1 className="display mt-4 text-[clamp(2.8rem,8.5vw,5.6rem)]">Turn any chat into a <span className="text-coral">Wrapped.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed opacity-90">
            Add a chat export and get a story of your year: the numbers, the funniest moments, what you actually talk about, who plays which part, and a card you can post. Made from your own messages, read on your own device.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Cta />
            <a href="#preview" className="text-sm font-extrabold underline underline-offset-4 opacity-85 hover:opacity-100">See what it looks like</a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="Works with">
            {APPS.map(a => <li key={a} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold">{a}</li>)}
          </ul>
        </div>
        <PhoneReel />
      </section>

      <section id="how" className="bg-cream text-plum">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="kicker text-coral">How to use it</p>
          <h2 className="display mt-3 text-4xl sm:text-5xl">Three steps. About two minutes.</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-3xl bg-white p-6 shadow-sm">
                <span className="grid size-11 place-items-center rounded-2xl bg-plum text-cream"><s.icon size={20} aria-hidden /></span>
                <p className="kicker mt-5 opacity-60">Step {i + 1}</p>
                <h3 className="display mt-1 text-2xl">{s.title}</h3>
                <p className="mt-2 leading-relaxed opacity-80">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm opacity-70">Instagram, Messenger, Telegram, Discord, Snapchat, LINE and SMS exports work too. The steps for each are on the “Make your Wrapped” page.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <p className="kicker text-gold">What it does</p>
        <h2 className="display mt-3 max-w-3xl text-4xl sm:text-5xl">Real numbers, with the fun parts left in.</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed opacity-85">Every number is counted from your chat. Nothing is invented: if it can’t be checked against your messages, it’s left out.</p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(f => (
            <li key={f.title} className="rounded-3xl bg-white/[.07] p-6">
              <f.icon className="text-gold" size={24} aria-hidden />
              <h3 className="display mt-4 text-2xl">{f.title}</h3>
              <p className="mt-2 leading-relaxed opacity-85">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="preview" className="bg-[#2d1d40]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-2">
          <div>
            <p className="kicker text-gold">Preview</p>
            <h2 className="display mt-3 text-4xl sm:text-5xl">One image for the group chat.</h2>
            <p className="mt-4 text-lg leading-relaxed opacity-85">Every Wrapped ends with cards made for sharing: your year, a head-to-head (or the cast of a group), and the records you set. Pick a colour, then save or share. These ones are made from a made-up chat.</p>
            <ul className="mt-6 space-y-2 text-[15px] opacity-90">
              <li className="flex gap-2"><Download size={18} className="mt-0.5 shrink-0 text-gold" aria-hidden /> Save as a PNG, ready for a status or story.</li>
              <li className="flex gap-2"><Share2 size={18} className="mt-0.5 shrink-0 text-gold" aria-hidden /> Share straight from your phone’s share sheet.</li>
            </ul>
            <div className="mt-8"><Cta>Make mine</Cta></div>
          </div>
          <CardPreview />
        </div>
      </section>

      <section id="privacy" className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <ShieldCheck className="text-gold" size={32} aria-hidden />
            <h2 className="display mt-4 text-4xl sm:text-5xl">Your chat stays yours.</h2>
            <p className="mt-4 leading-relaxed opacity-85">Read the answers to the questions people ask first.</p>
          </div>
          <div className="divide-y divide-white/15 rounded-3xl bg-white/[.07] px-6">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-extrabold">{q}<span aria-hidden className="text-gold transition group-open:rotate-45">+</span></summary>
                <p className="mt-3 leading-relaxed opacity-85">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-coral text-plum">
        <div className="mx-auto max-w-4xl px-6 py-20 text-center">
          <h2 className="display text-4xl sm:text-6xl">Ready to see your year?</h2>
          <p className="mt-4 text-lg font-semibold opacity-80">Bring a chat export. It takes about two minutes.</p>
          <Link href="/make" className="mt-8 inline-flex items-center gap-2 rounded-full bg-plum px-8 py-4 text-base font-extrabold text-cream">Make your Wrapped <ArrowRight size={18} aria-hidden /></Link>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-6 py-8 text-sm opacity-60">Wrapped Studio · your chat is read on your device.</footer>
    </main>
  )
}
