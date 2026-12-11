// "Let AI decide": what the chat looks like (couple, friends, family, group…)
// and which mood suits it. The same signals go to the AI when it's on; these
// rules are the fallback, so the choice is never left empty.
import type { Mode, Mood } from "./generic.ts"
import type { Msg } from "./whatsapp.ts"

const LOVE = /\bi (?:really |do |still |just )?love (?:you|u)\b|^(?:love (?:you|u)|ily)\b/im
const PET = /\b(?:bab(?:y|e|es)|bae|darling|sweetheart|sweetie|honey|my love|my heart|hubby|wifey|boo)\b/i
const HEART = /❤️|🥰|😍|💕|💖|💗|🫶|😘|💋/u
const MISS = /\bmiss(?:ed|ing)? (?:you|u)\b/i
const FAMILY = /\b(?:mum|mom|mummy|mommy|mama|mother|dad|daddy|papa|father|sis|sister|bro|brother|aunty|auntie|uncle|cousin|grandma|grandpa|granny|nephew|niece|family)\b/i
const LAUGH = /😂|🤣|💀|\b(?:a?ha(?:ha)+h?|lo+l|lmf?ao+|hehe+)\b/i

const RELATIONSHIP_CUES: [Mode, RegExp][] = [
  ["couple", /\b(?:you(?:'re| are) my (?:boyfriend|girlfriend|husband|wife|partner)|i(?:'m| am) your (?:boyfriend|girlfriend|husband|wife|partner)|we(?:'re| are) (?:dating|married|a couple)|our (?:relationship|wedding|anniversary))\b/iu],
  ["family", /\b(?:you(?:'re| are) my (?:sister|brother|cousin|mother|father|aunt|uncle|daughter|son)|i(?:'m| am) your (?:sister|brother|cousin|mother|father|aunt|uncle|daughter|son)|our (?:mum|mom|dad|parents|grandma|grandpa))\b/iu],
  ["besties", /\b(?:you(?:'re| are) my best friend|i(?:'m| am) your best friend|we(?:'re| are) best (?:friends|mates))\b/iu],
  ["situationship", /\b(?:our situationship|we(?:'re| are) in a situationship|we (?:haven't|have not) made (?:it|us) official|we (?:haven't|have not) defined (?:it|us|the relationship))\b/iu],
]

export type RelationshipSample = { id: number; who: number; text: string; cue: Mode }

/** Keep a few direct clues from across the chat, independent of general conversation sampling. */
export function relationshipSamples(ms: Msg[]): RelationshipSample[] {
  const candidates = new Map<string, RelationshipSample>()
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i]
    const cue = RELATIONSHIP_CUES.find(([, pattern]) => pattern.test(m.text))?.[0]
    if (!cue || m.text.length > 220 || /https?:\/\/|\d{5,}/i.test(m.text)) continue
    const key = `${cue}:${m.who}:${m.day}`
    if (!candidates.has(key)) candidates.set(key, { id: i, who: m.who, text: m.text, cue })
  }
  return RELATIONSHIP_CUES.flatMap(([mode]) => {
    const hits = [...candidates.values()].filter(sample => sample.cue === mode)
    return hits.length > 1 ? [hits[0], hits[hits.length - 1]] : hits
  })
}

export function reviewedRelationship(answer: { relationship?: unknown; relationshipEvidence?: unknown }, samples: RelationshipSample[], group: boolean): Mode {
  if (group) return "group"
  const [mode] = pickValid(answer.relationship, MODE_IDS, 1)
  if (!mode || mode === "group" || mode === "friends") return "friends"
  const ids = new Set(Array.isArray(answer.relationshipEvidence) ? answer.relationshipEvidence : [])
  return samples.some(s => s.cue === mode && ids.has(s.id)) ? mode : "friends"
}

export type Signals = Record<string, number>

/** Rates per 1,000 texts, plus size. Counted locally; only these numbers (no text) describe the whole chat to the AI. */
export function signals(ms: Msg[], people: number): Signals {
  const k = 1000 / Math.max(1, ms.length)
  const rate = (re: RegExp) => Math.round(ms.filter(m => re.test(m.text)).length * k * 10) / 10
  const days = new Set(ms.map(m => m.day)).size
  const caps = ms.filter(m => { const l = m.text.replace(/[^\p{L}]/gu, ""); return l.length >= 8 && l === l.toUpperCase() && /\p{Lu}/u.test(l) }).length
  return {
    people,
    texts: ms.length,
    textsPerActiveDay: Math.round(ms.length / Math.max(1, days)),
    loveYou: rate(LOVE), petNames: rate(PET), hearts: rate(HEART), missYou: rate(MISS),
    family: rate(FAMILY), laughs: rate(LAUGH),
    shouting: Math.round(caps * k * 10) / 10, exclaims: rate(/[!?]{3,}/),
  }
}

/** The rules' guess: one or two relationships and moods. */
export function decide(s: Signals): { modes: Mode[]; moods: Mood[] } {
  const romance = s.loveYou + s.petNames + s.hearts * 0.5 + s.missYou
  let modes: Mode[]
  if (s.people > 2) modes = s.family >= 6 ? ["group", "family"] : ["group", "friends"]
  else if (romance >= 20) modes = ["couple"]
  else if (romance >= 7) modes = ["situationship"]
  else if (s.family >= 8) modes = ["family"]
  else modes = s.textsPerActiveDay >= 40 || s.laughs >= 150 ? ["besties"] : ["friends"]
  const score: Record<Mood, number> = {
    funny: s.laughs / 100,
    romantic: s.people > 2 ? 0 : romance / 20,
    unhinged: (s.shouting + s.exclaims) / 12,
    soft: 0.5,
  }
  const ranked = (Object.keys(score) as Mood[]).sort((a, b) => score[b] - score[a])
  const moods = ranked.filter((m, i) => i === 0 || (i === 1 && score[m] >= score[ranked[0]] * 0.75 && m !== "soft")).slice(0, 2)
  return { modes, moods }
}

export const MODE_IDS: Mode[] = ["couple", "situationship", "friends", "besties", "family", "group"]
export const MOOD_IDS: Mood[] = ["romantic", "funny", "unhinged", "soft"]
/** Only valid, distinct values from an AI answer; empty when there's nothing usable. */
export function pickValid<T extends string>(x: unknown, valid: T[], max: number): T[] {
  return [...new Set((Array.isArray(x) ? x : [x]).filter((v): v is T => valid.includes(v as T)))].slice(0, max)
}
