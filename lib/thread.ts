// Keeping an excerpt to one conversation. Without an explicit reply reference,
// two people texting at once can look like question and
// answer when they're really two threads. Two checks:
//   crossed  the "reply" arrived too soon to have been typed after reading the
//            line before it (only when the export records seconds)
//   linked   a reply with real content shares a word with what it answers, or is
//            a short reaction ("no way", "yes", "😂"), or starts like an answer
import type { Msg } from "./whatsapp.ts"
import { COMMON } from "./slang.ts"
import { LAUGH_G, LAUGH_TEXT_G } from "./laugh.ts"

const STOP = new Set("the and but for with from this that these those what when where why how who which you your yours are was were been have has had not just like then than them they their there here about into over also very really more most much some any all can could will would should shall did does doing done get got going went come make made know think said say tell told want need yes yeah okay lol haha didnt dont cant wont isnt wasnt arent doesnt havent ive youre thats whats".split(" "))
// Words of pure reaction: they don't make a reply about something else.
const REACTION = new Set("speechless dead dying crying cry screaming scream stop stoppp omg wow wild mad crazy iconic legend gone nooo noo noway way lmaoo lmao funny hilarious tears weak sick insane unreal bruh bro sis girl babe abeg chai omo ehen".split(" "))

/** Does this export record seconds? (Most iPhone exports do; Android ones show minutes only.) */
export const hasSeconds = (ms: Msg[]) => ms.some(m => Math.floor(m.at / 1000) % 60 !== 0)

/** Characters a person would type, with each emoji as one. */
const typed = (t: string) => [...t.replace(/\s+/g, " ").trim()].length

/**
 * b came too soon after a to have been written in reply to it: at least 2 s to
 * read, then about 6 characters a second of typing. Only meaningful with seconds.
 */
export function crossed(a: Msg, b: Msg, seconds: boolean) {
  if (b.repliesTo?.length) return !b.repliesTo.some(id => a.ids?.includes(id))
  if (!seconds || a.who === b.who) return false
  return (b.at - a.at) / 1000 < 2 + typed(b.text) / 6
}

export function sharesTopic(a: string, b: string, minimum = 1) {
  const key = content(a)
  let matches = 0
  for (const word of content(b)) if (key.has(word) && ++matches >= minimum) return true
  return false
}

// Keep codes and similar access details out of automatically selected quotes.
export const privateQuote = (text: string) => /\b(?:otp|passcode|password|verification code|pin)\b/i.test(text) && /\d{4,}/.test(text)

/** Resolve references once. Duplicate or missing identifiers are ambiguous. */
export function replyLinks(ms: Msg[]) {
  const byId = new Map<string, number | null>()
  const targets = new Map<number, number>()
  const children = new Map<number, number>()
  ms.forEach((m, i) => {
    for (const id of m.ids ?? []) byId.set(id, byId.has(id) ? null : i)
  })
  ms.forEach((m, i) => {
    const parents = new Set((m.repliesTo ?? []).map(id => byId.get(id)))
    if (parents.size === 1) {
      const target = parents.values().next().value
      if (typeof target === "number" && target < i) {
        targets.set(i, target)
        if (!children.has(target)) children.set(target, i)
      }
    }
  })
  return { targets, children }
}

/** Content words, roughly stemmed ("printed" and "printer" both → "print"). */
function content(t: string) {
  const ws = t.toLowerCase().replace(/’/g, "'").replace(/https?:\/\/\S+/g, " ").replace(/(\p{L})\1{2,}/gu, "$1$1").match(/\p{L}[\p{L}'-]*/gu) ?? []
  return new Set(ws.map(w => w.replace(/'/g, "")).filter(w => w.length >= 3 && !STOP.has(w) && !COMMON.has(w) && !REACTION.has(w)).map(w => (w.length > 5 ? w.slice(0, 5) : w)))
}
const ANSWER = /^\s*(?:yes|yeah|yea|yep|no|nope|nah|maybe|sure|of course|definitely|never|always|exactly|true|false|i think|i guess|because|cos|cause|probably|not really|not yet|sí|si|oui|non|ja|nein|haan|nahi|ehn|ehen|lie|i did|i didn't|i do|i don't|it is|it's not)\b/iu

/**
 * Is `reply` plausibly answering `said` (one or more lines from the other person)?
 * Pure reactions ("😂", "no way") and answer-shaped replies ("yes", "because…") are;
 * anything with more to say needs a word in common. A reply that asks about
 * something unrelated isn't an answer. strict: for a laugh followed by a comment,
 * where the comment has to be about the line laughed at.
 */
export function linked(said: string, reply: string, strict = false) {
  const words = reply.replace(LAUGH_G, " ").replace(LAUGH_TEXT_G, " ").replace(/[\p{Extended_Pictographic}️]/gu, " ")
  const mine = content(words)
  if (ANSWER.test(words)) return true
  const theirs = content(said)
  for (const w of mine) if (theirs.has(w)) return true
  // A laugh with a comment: the comment has to be about the line, or be pure reaction.
  if (strict) return !/\p{L}{2,}/u.test(words) || !mine.size
  // A question wants an answer: plain laughing is still a reaction, and a short reply with
  // substance ("use the side door by the bakery") can be one, but a bare remark that ignores
  // it ("you're not funny") or a long reply about something else is another thread.
  if (/[?？]\s*$/u.test(said.trim())) return !/\p{L}{2,}/u.test(words) || (mine.size >= 1 && mine.size <= 5)
  if (!mine.size) return true
  if (/\?\s*$/.test(words.trim())) return false
  return mine.size <= 5
}

/**
 * The longest stretch around index k, from `a` to `b`, that reads as one thread:
 * no reply that crossed, and every change of speaker after k linked to what came before.
 * Lines before k are kept only while each change of speaker is a real reply.
 */
// One person's next text continues their thought when it follows quickly or stays on the subject;
// texts minutes apart about other things are separate threads ("eggs", then "they all look good").
const continues = (prev: Msg, next: Msg) => next.at - prev.at <= 90_000 || linked(prev.text, next.text, true)

export function oneThread(ms: Msg[], a: number, k: number, b: number, seconds: boolean): [number, number] {
  let start = k
  while (start > a && !crossed(ms[start - 1], ms[start], seconds) && (ms[start - 1].who === ms[start].who ? continues(ms[start - 1], ms[start]) : linked(ms[start - 1].text, ms[start].text))) start--
  let end = k
  while (end < b) {
    const next = ms[end + 1]
    if (crossed(ms[end], next, seconds)) break
    if (next.who === ms[end].who && !continues(ms[end], next)) break
    if (next.who !== ms[end].who) {
      // What the reply answers: the other speaker's run of texts just before it.
      let i = end
      const said: string[] = []
      while (i >= start && ms[i].who === ms[end].who) { said.unshift(ms[i].text); i-- }
      if (!linked(said.join(" "), next.text)) break
    }
    end++
  }
  return [start, end]
}
