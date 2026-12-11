// The generator's worker. The chat file is read and analysed here, in the
// viewer's own browser; it's never uploaded, stored or sent anywhere. Only the
// numbers and the chosen highlights leave this worker.
import { unzipSync, strFromU8 } from "fflate"
import { cleanMessages, senders, type DateOrder, type Msg, type Raw } from "./whatsapp.ts"
import { readConversations, type Conversation, type InFile } from "./formats.ts"
import { buildRecap, findHighlights, MOOD_STYLE, type Mode, type Mood, type Recap } from "./generic.ts"
import { decide, signals } from "./decide.ts"
import { vetInput } from "./vet.ts"
import { chatSamples, slangCandidates } from "./slang.ts"
import { compareExports, finishMerge, reconcileExports, type MergedMessage } from "./reconcile.ts"
import { conversationHabits } from "./conversation-habits.ts"

let files: InFile[] = []
let convs: Conversation[] = []
let raws: Raw[] = []
let all: Msg[] = []
/** The texts in the chosen dates, kept for the maker's own search ("add a moment"). Never leaves this worker except as the excerpt they pick. */
let inRangeMs: Msg[] = []
let records = 0
let secondFiles: InFile[] = []
let second: Conversation | undefined
let comparison: ReturnType<typeof compareExports> | undefined
let plan: ReturnType<typeof reconcileExports> | undefined
let merged: MergedMessage[] | undefined
let mergePreview: ReturnType<typeof finishMerge> | undefined

const CHAT_FILE = /\.(?:txt|json|csv|xml)$/i
/** The chat files in an upload. A zip is searched for them; photos, videos and voice notes inside are skipped. */
function readFiles(name: string, buf: ArrayBuffer): InFile[] {
  const bytes = new Uint8Array(buf)
  if (/\.zip$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const found = unzipSync(bytes, { filter: f => CHAT_FILE.test(f.name) && !/(^|\/)(__MACOSX|\.)/.test(f.name) && f.originalSize < 200_000_000 })
    // iPhone zips call the chat "_chat.txt"; the zip's own name ("WhatsApp Chat - Lagos Crew.zip") has the chat's name.
    const base = name.split(/[\\/]/).pop()!.replace(/\.zip$/i, "")
    return Object.entries(found).map(([n, b]) => ({ name: /(^|\/)_chat\.txt$/i.test(n) ? `${base}.txt` : n, text: strFromU8(b) }))
  }
  return [{ name, text: new TextDecoder("utf-8").decode(bytes) }]
}

const textCount = (c: Conversation) => c.raws.filter(r => r.sender && !r.system && !r.media && r.body.trim()).length
const choices = (conversations: Conversation[]) => conversations.map(c => ({ id: c.id, label: c.label, source: c.source, count: textCount(c) })).filter(c => c.count > 0).sort((x, y) => y.count - x.count).slice(0, 300)

function resetMerge() {
  secondFiles = []; second = undefined; comparison = undefined; plan = undefined; merged = undefined; mergePreview = undefined; inRangeMs = []
}

function compareSecond(c: Conversation, order?: DateOrder) {
  second = c
  comparison = compareExports(raws, c.raws)
  const options = comparison.options.map(({ mapping, matches, offset, ambiguousOffset }) => ({ mapping, matches, offset, ambiguousOffset }))
  self.postMessage({ type: "merge-mapping", names: comparison.names, options, ambiguous: !!c.order?.ambiguous, order: order ?? c.order?.order })
}

function reviewMerge(page = 0, query = "") {
  if (!plan) return
  const result = mergePreview ??= finishMerge(plan)
  const start = Math.max(0, page) * 20
  const term = query.trim().toLowerCase()
  const found = term ? result.messages.filter(m => m.text.toLowerCase().includes(term)) : result.messages
  self.postMessage({ type: "merge-review", summary: result.summary, conflicts: merged ? [] : plan.conflicts.slice(start, start + 20), examples: found.slice(start, start + 20), found: found.length })
}

function use(c: Conversation, order?: DateOrder) {
  resetMerge()
  raws = c.raws
  records = raws.length
  const people = senders(raws)
  if (people.length < 2) throw new Error("Only one person sends texts in this chat, so there’s nothing to compare.")
  const firstDay = new Date(raws[0].at).toISOString().slice(0, 10)
  const lastDay = new Date(raws[raws.length - 1].at).toISOString().slice(0, 10)
  self.postMessage({ type: "loaded", id: c.id, people, source: c.source, label: c.label, order: order ?? c.order?.order ?? "dmy", ambiguous: !!c.order?.ambiguous, firstDay, lastDay, records })
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data
  try {
    if (msg.type === "load") {
      files = readFiles(msg.name, msg.buffer)
      if (!files.length) throw new Error("That zip has no chat inside. Export the chat again and pick the .zip, .txt, .json, .csv or .xml file.")
      convs = readConversations(files, msg.order as DateOrder | undefined)
      if (!convs.length) throw new Error("We couldn’t find a chat in that file. Check it’s an export from WhatsApp, Instagram, Messenger, Telegram, Discord, Snapchat, LINE or an SMS backup.")
      if (convs.length === 1) use(convs[0])
      else self.postMessage({ type: "choose", conversations: choices(convs) })
    } else if (msg.type === "pick") {
      if (msg.order) convs = readConversations(files, msg.order)
      const c = convs.find(x => x.id === msg.id)
      if (!c) throw new Error("That chat couldn’t be found. Try adding the file again.")
      use(c, msg.order)
    } else if (msg.type === "merge-load") {
      resetMerge()
      secondFiles = readFiles(msg.name, msg.buffer)
      const found = readConversations(secondFiles)
      if (!found.length) throw new Error("We couldn’t find a chat in the second export.")
      if (found.length === 1) compareSecond(found[0])
      else self.postMessage({ type: "merge-choose", conversations: choices(found) })
    } else if (msg.type === "merge-pick") {
      const c = readConversations(secondFiles, msg.order).find(c => c.id === (msg.id ?? second?.id))
      if (!c) throw new Error("We couldn’t find that conversation in the second export.")
      compareSecond(c, msg.order)
    } else if (msg.type === "merge-compare") {
      if (!comparison) return
      plan = reconcileExports(comparison, msg.mapping, msg.offset)
      mergePreview = undefined
      reviewMerge()
    } else if (msg.type === "merge-review") {
      reviewMerge(msg.page, msg.query)
    } else if (msg.type === "merge-accept") {
      if (!plan) return
      const result = finishMerge(plan, msg.resolutions)
      merged = result.messages
      mergePreview = result
      self.postMessage({ type: "merge-accepted", summary: result.summary, range: [merged[0].day, merged.at(-1)!.day] })
      reviewMerge()
    } else if (msg.type === "merge-remove") {
      resetMerge()
    } else if (msg.type === "build") {
      // Selected tags supplement the automatic choices.
      const { names_in_file, modes: pickedModes, moods: pickedMoods, style: pickedStyle, ...options } = msg.options
      // Keep source records in the worker. Public analysis gets the same text shape as a single export.
      all = merged?.map(({ origins: _, ...message }) => message) ?? cleanMessages(raws, names_in_file)
      const inRange = all.filter(m => m.day >= options.range[0] && m.day <= options.range[1])
      inRangeMs = inRange
      const sig = signals(inRange, names_in_file.length)
      const guess = decide(sig)
      const modes: Mode[] = [...new Set<Mode>([...guess.modes, ...(pickedModes ?? [])])]
      const moods: Mood[] = [...new Set<Mood>([...guess.moods, ...(pickedMoods ?? [])])]
      const auto = { mode: true, mood: true, by: "rules" as const }
      const recap: Recap = buildRecap(all, {
        ...options, mode: modes[0], modes, mood: moods[0], moods, style: pickedStyle ?? MOOD_STYLE[moods[0]],
        auto, excluded: merged ? (records - plan!.first) + (second!.raws.length - plan!.second) : records - all.length,
      })
      if (merged) {
        recap.conversation = conversationHabits(inRange, names_in_file.length)
        for (const [id, name, counts, detail] of [
          ["revival", "The Conversation Reviver", recap.conversation.revivals, "times they restarted the chat after a day of quiet"],
          ["goodnight", "First to Say Goodnight", recap.conversation.goodnights, "nights they sent the first goodnight"],
        ] as const) {
          const who = counts[1] > counts[0] ? 1 : 0
          if (counts[who] >= 3 && counts[who] >= counts[1 - who] + 2) {
            recap.awards.push({ id, name, who, line: `${counts[who]} ${detail}.` })
          }
        }
      }
      if (!recap.stats.texts) throw new Error("No texts from the people you picked in that date range.")
      // Twice as many highlight candidates, for the optional AI check to choose from.
      const spare = findHighlights(inRange, recap.names, 3)
      const slangInput = { ...slangCandidates(inRange, recap.names), signals: sig, samples: chatSamples(inRange), addedModes: pickedModes, addedMoods: pickedMoods }
      self.postMessage({ type: "built", recap, slangInput, spare, vet: vetInput(spare, recap) })
    } else if (msg.type === "search") {
      // The maker looks for a moment they remember. Matches stay on this device.
      const q = String(msg.q ?? "").toLowerCase().trim()
      const found = q.length < 2 ? [] : inRangeMs.flatMap((m, i) => (m.text.toLowerCase().includes(q) ? [{ i, who: m.who, text: m.text.slice(0, 200), day: m.day }] : [])).slice(-60).reverse()
      self.postMessage({ type: "found", q, found })
    } else if (msg.type === "excerpt") {
      // The exchange around a chosen text: a few lines either side, within one stretch of chat.
      const i = Number(msg.i), before = Math.min(8, Math.max(0, Number(msg.before ?? 2))), after = Math.min(8, Math.max(0, Number(msg.after ?? 2)))
      const m = inRangeMs[i]
      if (!m) throw new Error("That text couldn’t be found. Try searching again.")
      let a = i, b = i
      while (a > 0 && i - a < before && m.at - inRangeMs[a - 1].at <= 2 * 36e5) a--
      while (b < inRangeMs.length - 1 && b - i < after && inRangeMs[b + 1].at - m.at <= 2 * 36e5) b++
      const lines = inRangeMs.slice(a, b + 1).map((x, j) => ({ who: x.who, text: x.text, at: x.at, key: a + j === i, skipped: 0 }))
      self.postMessage({ type: "excerpt", i, before: i - a, after: b - i, canBefore: a > 0, canAfter: b < inRangeMs.length - 1, lines, day: m.day })
    } else if (msg.type === "forget") {
      resetMerge()
      files = []; convs = []; raws = []; all = []; records = 0
    }
  } catch (err) {
    self.postMessage({ type: String(msg.type).startsWith("merge-") ? "merge-error" : "error", error: err instanceof Error ? err.message : "Something went wrong reading that file." })
  }
}
