// What a chat is mostly about, counted on the device from every text.
//
// The chat is split into conversations (a gap of 90 minutes or more starts a new
// one). Each text is checked against topic word lists (several languages), and
// a conversation's main topics are the one or two it mentions most. Everything
// here is a count from the chat; an AI may later name a topic more specifically
// ("work at the startup") and add a line about it, from a few short excerpts.
import type { Msg } from "./whatsapp.ts"
import type { HLine, Per } from "./generic.ts"
import { COMMON } from "./slang.ts"
import { hasSeconds, oneThread } from "./thread.ts"
import type { Crew } from "./group.ts"

export type Topic = {
  id: string
  /** The general topic, e.g. "Work". */
  name: string
  emoji: string
  /** Conversations where this was one of the two most-mentioned topics. */
  convos: number
  /** Texts that mention it, and by whom. */
  texts: number
  by: Per
  /** The words from its list this chat used most. */
  words: string[]
  /** Other words that come up far more in these conversations than elsewhere (names of places, projects…). */
  signature: string[]
  /** The month it came up most, "2026-03". */
  peak: string
  /** Up to three short exchanges about it, from different months. */
  examples: { day: string; lines: HLine[] }[]
  /** AI: a more specific name, and a line about what was said. */
  label?: string
  summary?: string
}
export type Topics = {
  /** Conversations of 4+ texts. */
  convos: number
  list: Topic[]
  /** AI: one or two sentences on what the chat is mostly about. */
  overall?: string
}

/** Topic lists. Stems match the start of a word ("cook" → cooking, cooked). Keep words specific: no "good", "time". */
const LISTS: { id: string; name: string; emoji: string; words: string }[] = [
  { id: "work", name: "Work", emoji: "💼", words: "work job office boss meeting client salary deadline interview colleague coworker manager shift promotion hr payroll project presentation onboard standup resign hired hiring contract freelanc gig trabajo jefe oficina reunión travail boulot bureau réunion patron trabalho escritório kaam naukri" },
  { id: "school", name: "School", emoji: "📚", words: "school classes exam lecture lecturer assignment semester uni university campus grade study studying thesis project homework teacher student revision result escuela clase examen universidad école examen fac université escola prova padhai exam" },
  { id: "food", name: "Food", emoji: "🍲", words: "eat eaten eating ate food hungry lunch dinner breakfast cook rice jollof chicken pizza suya shawarma restaurant snack chop beans yam bread meat soup stew fries burger noodles indomie amala eba plantain dessert cake chocolate coffee tea comida comer almuerzo cena desayuno manger repas dîner déjeuner bouffe comer jantar almoço khana khaana biryani roti" },
  { id: "money", name: "Money", emoji: "💸", words: "money pay paid payment price cost naira dollar pounds euro transfer account bank cash broke budget rent owe debt loan expensive cheap savings invest dinero pagar plata argent payer fric dinheiro pagar paisa paise rupee" },
  { id: "family", name: "Family", emoji: "👨‍👩‍👧", words: "mum mom mummy mama mother dad daddy papa father sister brother sibling aunty auntie uncle cousin grandma grandpa granny family parents niece nephew mamá papá hermano hermana familia abuela maman frère sœur famille mãe pai irmão irmã família bhai didi behen mummy papa maa" },
  { id: "plans", name: "Plans & going out", emoji: "🎉", words: "weekend party outing hangout hang meetup visit saturday sunday friday club concert birthday wedding event fiesta finde sábado salir soirée sortir samedi festa sábado plan" },
  { id: "travel", name: "Getting around & travel", emoji: "✈️", words: "travel trip flight airport visa passport hotel road bus uber bolt taxi traffic drive driving journey station train holiday vacation abroad viaje vuelo aeropuerto voyage vol aéroport gare viagem voo" },
  { id: "health", name: "Health", emoji: "🩺", words: "sick doctor hospital pain headache medicine malaria fever cold cough clinic drugs injection gym workout exercise ill period cramps enfermo médico hospital malade médecin hôpital doente médico bimar" },
  { id: "tech", name: "Tech & building things", emoji: "💻", words: "laptop code coding app bug deploy website backend frontend server figma design ui ux github database api frontend react python javascript developer dev build production app laptop computer software" },
  { id: "faith", name: "Faith", emoji: "🙏", words: "pray prayer church mosque amen bless blessing sallah ramadan allah jesus quran bible fasting juma sermon service dios iglesia dieu église deus igreja bhagwan" },
  { id: "screen", name: "Shows, music & games", emoji: "🎬", words: "movie series episode season netflix watching song music album playlist artist film anime game gaming football match game concert spotify youtube tiktok kdrama drama película serie canción musique chanson série filme música" },
  { id: "style", name: "Shopping & style", emoji: "🛍️", words: "buy bought order shop shopping dress shoes clothes outfit hair wig braids nails makeup bag jewelry perfume tailor fabric compra ropa vestido zapatos acheter vêtements robe chaussures roupa comprar" },
  { id: "home", name: "Home & chores", emoji: "🏠", words: "wash washing clean cleaning laundry generator nepa electricity water landlord house apartment room fridge kitchen chores repairs plumber casa limpiar maison ménage linge casa limpar" },
]

/** Word lists as stems: a text mentions the topic when a word starts with a stem (short stems must match whole). */
const STEMS = LISTS.map(l => ({ ...l, stems: [...new Set(l.words.toLowerCase().split(/\s+/))] }))
const WORD = /\p{L}[\p{L}'’-]*/gu
const hitsIn = (words: string[], stems: string[]) => {
  const found: string[] = []
  for (const w of words) for (const s of stems) if (s.length <= 3 ? w === s : w.startsWith(s) && w.length <= s.length + 4) { found.push(s); break }
  return found
}
const STOP = new Set("the and but for with from this that these those what when where why how who which you your are was were been have has had not just like then than them they their there here about into over also very really more most much some any all can could will would should did does doing done get got going went come make made know think said say tell told want need yes yeah okay lol haha dont didnt cant wont isnt its im ive youre thats whats one two today now well even still back sha abi oh ooo seems asking mins minutes hours week weeks month months jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december monday tuesday wednesday thursday ran run runs running wants wanted whole gets getting bring brought extra tonight ending ends started start starting keep kept put take took give gave gives find found feel felt look looking looks seem left leave call called first last next same other another new old big little long great nice sure maybe already always never ever again yet since because while though actually literally honestly pls please thank thanks".split(" "))

const GAP = 90 * 60_000
const MAX_LINE = 280

export function findTopics(ms: Msg[], people = 2, max = 5): Topics {
  // Conversations: runs of texts with no 90-minute gap.
  const convs: [number, number][] = []
  for (let i = 0, s = 0; i < ms.length; i++) if (i === ms.length - 1 || ms[i + 1].at - ms[i].at >= GAP) { if (i - s + 1 >= 4) convs.push([s, i]); s = i + 1 }
  const words = ms.map(m => (m.text.toLowerCase().replace(/https?:\/\/\S+/g, " ").match(WORD) ?? []).map(w => w.replace(/['’]/g, "")))
  const hits = words.map(ws => STEMS.map(t => hitsIn(ws, t.stems)))

  type Acc = { convos: number[]; texts: number; by: number[]; stems: Map<string, number>; months: Map<string, number> }
  const acc: Acc[] = STEMS.map(() => ({ convos: [], texts: 0, by: Array(people).fill(0), stems: new Map(), months: new Map() }))
  for (let i = 0; i < ms.length; i++) STEMS.forEach((_, t) => {
    const h = hits[i][t]
    if (!h.length) return
    const a = acc[t]
    a.texts++; if (ms[i].who < people) a.by[ms[i].who]++
    for (const s of h) a.stems.set(s, (a.stems.get(s) ?? 0) + 1)
    const m = ms[i].day.slice(0, 7); a.months.set(m, (a.months.get(m) ?? 0) + 1)
  })
  // Each conversation's main topics: the one or two mentioned in the most texts (at least two texts).
  for (let c = 0; c < convs.length; c++) {
    const [s, e] = convs[c]
    const n = STEMS.map((_, t) => { let k = 0; for (let i = s; i <= e; i++) if (hits[i][t].length) k++; return k })
    const order = n.map((k, t) => [k, t] as const).filter(([k]) => k >= 2).sort((a, b) => b[0] - a[0]).slice(0, 2)
    for (const [, t] of order) acc[t].convos.push(c)
  }

  // Overall word counts, for the signature words.
  const total = new Map<string, number>()
  let totalWords = 0
  for (const ws of words) for (const w of ws) if (w.length >= 3 && !STOP.has(w) && !COMMON.has(w)) { total.set(w, (total.get(w) ?? 0) + 1); totalWords++ }

  const seconds = hasSeconds(ms)
  const list: Topic[] = []
  const ranked = acc.map((a, t) => ({ a, t })).filter(x => x.a.convos.length >= Math.max(3, convs.length * 0.03)).sort((x, y) => y.a.convos.length - x.a.convos.length).slice(0, max)
  for (const { a, t } of ranked) {
    const L = STEMS[t]
    // Words much more common in this topic's conversations than in the chat overall.
    // Only from texts that mention the topic, and only words used in 3+ of its conversations.
    const local = new Map<string, number>(), spread = new Map<string, Set<number>>()
    let localWords = 0
    for (const c of a.convos) for (let i = convs[c][0]; i <= convs[c][1]; i++) if (hits[i][t].length) for (const w of words[i]) if (w.length >= 3 && !STOP.has(w) && !COMMON.has(w)) {
      local.set(w, (local.get(w) ?? 0) + 1); localWords++
      if (!spread.has(w)) spread.set(w, new Set()); spread.get(w)!.add(c)
    }
    const listed = (w: string) => STEMS.some(x => hitsIn([w], x.stems).length)
    const signature = [...local].filter(([w, n]) => n >= 4 && spread.get(w)!.size >= 3 && !listed(w) && !/\d/.test(w))
      .map(([w, n]) => [w, (n / localWords) / ((total.get(w) ?? n) / totalWords) * Math.log(n)] as const)
      .filter(([, lift]) => lift > 2.5).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([w]) => w)
    // Examples: the conversations that talk about it most densely, from different months.
    // In each conversation, the six-text stretch that mentions it most; the excerpt opens on its first mention.
    const dense = a.convos.map(c => {
      const [s, e] = convs[c]
      let best = 0, first = -1
      for (let i = s; i <= e; i++) {
        if (!hits[i][t].length || ms[i].text.length > MAX_LINE) continue
        let k = 0
        for (let j = i; j <= Math.min(e, i + 5); j++) if (hits[j][t].length) k++
        if (k > best) { best = k; first = i }
      }
      return { c, first, score: best }
    }).filter(x => x.first >= 0 && x.score >= 2).sort((x, y) => y.score - x.score || ms[y.first].at - ms[x.first].at)
    // Different months first, so the examples show the topic across the year.
    const examples: Topic["examples"] = []
    const usedMonths = new Set<string>(), usedConvs = new Set<number>()
    const months = new Set(dense.map(d => ms[d.first].day.slice(0, 7)))
    for (const d of [...dense, ...dense]) {
      if (examples.length >= 3) break
      const month = ms[d.first].day.slice(0, 7)
      if (usedConvs.has(d.c) || (usedMonths.has(month) && usedMonths.size < Math.min(3, months.size))) continue
      const [s, e] = convs[d.c]
      let hi = d.first
      while (hi < e && hi - d.first < 5 && ms[hi + 1].text.length <= MAX_LINE) hi++
      const [a2, b2] = oneThread(ms, d.first, d.first, hi, seconds)
      let k = 0
      for (let i = a2; i <= b2; i++) if (hits[i][t].length) k++
      if (k < 2 || new Set(ms.slice(a2, b2 + 1).map(m => m.who)).size < 2) continue
      usedMonths.add(month); usedConvs.add(d.c)
      examples.push({ day: ms[d.first].day, lines: ms.slice(a2, b2 + 1).map((m, j) => ({ who: m.who, text: m.text, at: m.at, key: a2 + j === d.first, skipped: 0 })) })
    }
    list.push({
      id: `topic-${L.id}`, name: L.name, emoji: L.emoji, convos: a.convos.length, texts: a.texts, by: a.by,
      words: [...a.stems].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([s]) => s),
      signature, peak: [...a.months].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "", examples,
    })
  }
  return { convos: convs.length, list }
}

// ── AI naming ──────────────────────────────────────────────────────────────
/** threads: a group's biggest conversations, to title and sum up. */
export type TopicInput = { threads?: { id: string; kind: string; people: number; texts: number; lines: { who: number; text: string }[] }[]; topics: { id: string; name: string; words: string[]; signature: string[]; share: number; lines: { who: number; text: string }[][] }[] }
export type TopicAnswer = { topics?: unknown; overall?: unknown; overallEvidence?: unknown; threads?: unknown }

export function topicInput(t: Topics | undefined, crew?: Crew): TopicInput {
  return {
    ...(crew?.threads.length ? { threads: crew.threads.filter(x => x.lines.length >= 3).map(x => ({ id: x.id, kind: x.kind, people: x.people, texts: x.texts, lines: x.lines.map(l => ({ who: l.who, text: l.text.slice(0, 220) })) })) } : {}),
    topics: (t?.list ?? []).map(x => ({
      id: x.id, name: x.name, words: x.words, signature: x.signature, share: t?.convos ? Math.round((x.convos / t.convos) * 100) : 0,
      lines: x.examples.map(e => e.lines.slice(0, 6).map(l => ({ who: l.who, text: l.text.slice(0, 220) }))),
    })),
  }
}

/** AI text can't carry numbers (the counts come from the chat) or speaker letters. */
const clean = (v: unknown, max: number) => {
  if (typeof v !== "string") return ""
  const s = v.replace(/\s+/g, " ").trim()
  return !s || s.length > max || /\d/.test(s) || /\bP\d\b/.test(s) ? "" : s
}

/** Titles and summaries for a group's biggest conversations. Counts and quotes stay the chat's own. */
export function applyThreads(crew: Crew, answer: TopicAnswer): Crew {
  const items = new Map<string, Record<string, unknown>>()
  for (const x of Array.isArray(answer.threads) ? answer.threads : []) if (x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string") items.set((x as { id: string }).id, x as Record<string, unknown>)
  return { ...crew, threads: crew.threads.map(x => {
    const a = items.get(x.id)
    if (!a || !Array.isArray(a.evidence)) return x
    const speakers = new Set(a.evidence.filter(n => Number.isInteger(n) && n >= 1 && n <= x.lines.length).map(n => x.lines[n - 1].who))
    if (speakers.size < 2) return x
    const title = clean(a.title, 48).replace(/[.!]+$/, ""), summary = clean(a.summary, 160)
    return { ...x, ...(title ? { title } : {}), ...(summary ? { summary } : {}) }
  }) }
}

export function applyTopics(t: Topics, answer: TopicAnswer): Topics {
  const items = new Map<string, Record<string, unknown>>()
  for (const x of Array.isArray(answer.topics) ? answer.topics : []) if (x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string") items.set((x as { id: string }).id, x as Record<string, unknown>)
  const supported = new Set<string>()
  const list = t.list.map(x => {
    const a = items.get(x.id)
    if (!a || !Array.isArray(a.evidence)) return x
    const known = new Set(a.evidence.filter(n => Number.isInteger(n) && n >= 1 && n <= Math.min(3, x.examples.length)))
    if (known.size < 2) return x
    const label = clean(a.name, 40).replace(/[.!]+$/, ""), summary = clean(a.summary, 140)
    if (summary) supported.add(x.id)
    return { ...x, ...(label ? { label } : {}), ...(summary ? { summary } : {}) }
  })
  const cited: unknown[] = Array.isArray(answer.overallEvidence) ? answer.overallEvidence : []
  const overall = cited.length && cited.every(id => typeof id === "string" && supported.has(id)) ? clean(answer.overall, 220) : ""
  return { ...t, list, ...(overall ? { overall } : {}) }
}
