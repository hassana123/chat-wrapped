// How well the phrase lists fit this chat. Laughs, sweet lines and questions are found
// from word lists, so a chat in a language mix the lists don't know quietly gets undercounted.
// This reads the texts (on this device only) and says what it can't recognise, so the
// lists can be extended and a maker can be told when the numbers may run low.
import { laughter } from "./laugh.ts"
import { LOVE, SWEET } from "./generic.ts"
import { COMMON } from "./slang.ts"

export type Coverage = {
  texts: number
  /** Share of texts the lists recognised as a laugh or a sweet line. */
  recognised: number
  /** Share of words that are common English function words: low means mostly another language. */
  english: number
  /** Share of texts written mostly outside the Latin alphabet. */
  otherScript: number
  /** Short texts sent again and again that no list recognises: likely reactions or greetings to add. */
  unknown: { text: string; n: number }[]
  /** One plain sentence for the person making the Wrapped, or "" when nothing stands out. */
  warning: string
}

const squash = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, "").replace(/(\p{L})\1{2,}/gu, "$1$1").replace(/\s+/g, " ").trim()

export function phraseCoverage(bodies: string[], maxUnknown = 12): Coverage {
  const texts = bodies.map(b => b.trim()).filter(Boolean)
  const n = texts.length
  if (!n) return { texts: 0, recognised: 0, english: 0, otherScript: 0, unknown: [], warning: "" }
  let known = 0, words = 0, common = 0, other = 0
  const short = new Map<string, number>()
  for (const t of texts) {
    const hit = laughter(t) > 0 || SWEET.test(t) || LOVE.test(t)
    if (hit) known++
    const letters = t.match(/\p{L}/gu) ?? []
    if (letters.length && letters.filter(c => /\p{Script=Latin}/u.test(c)).length / letters.length < 0.5) other++
    const toks = squash(t).split(" ").filter(Boolean)
    for (const w of toks) { words++; if (COMMON.has(w)) common++ }
    if (!hit && toks.length >= 1 && toks.length <= 3 && t.length <= 24 && toks.some(w => !COMMON.has(w) && w.length >= 3)) {
      const k = toks.join(" "); short.set(k, (short.get(k) ?? 0) + 1)
    }
  }
  const floor = Math.max(6, Math.round(n * 0.0005))
  const unknown = [...short].filter(([, c]) => c >= floor).sort((a, b) => b[1] - a[1]).slice(0, maxUnknown).map(([text, c]) => ({ text, n: c }))
  const english = words ? common / words : 0, recognised = known / n, otherScript = other / n
  const warning = otherScript > 0.3
    ? "Much of this chat is in a script the laugh and sweet-line lists don’t cover, so laughs and highlights may be undercounted."
    : english < 0.12 && words > 200
      ? "This chat looks mostly non-English. Laughs and questions are found with word lists that cover a few languages, so some may be missed."
      : ""
  return { texts: n, recognised, english, otherScript, unknown, warning }
}
