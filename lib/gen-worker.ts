// The generator's worker. The chat file is read and analysed here, in the
// viewer's own browser; it's never uploaded, stored or sent anywhere. Only the
// numbers and the chosen highlights leave this worker.
import { unzipSync, strFromU8 } from "fflate"
import { cleanMessages, senders, type DateOrder, type Msg, type Raw } from "./whatsapp.ts"
import { readConversations, type Conversation, type InFile } from "./formats.ts"
import { buildRecap, findHighlights, MOOD_STYLE, type Mode, type Mood, type Recap } from "./generic.ts"
import { decide, signals } from "./decide.ts"
import { vetInput } from "./vet.ts"
import { slangCandidates } from "./slang.ts"

let files: InFile[] = []
let convs: Conversation[] = []
let raws: Raw[] = []
let all: Msg[] = []
let records = 0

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

function use(c: Conversation) {
  raws = c.raws
  records = raws.length
  const people = senders(raws)
  if (people.length < 2) throw new Error("Only one person sends texts in this chat, so there’s nothing to compare.")
  const firstDay = new Date(raws[0].at).toISOString().slice(0, 10)
  const lastDay = new Date(raws[raws.length - 1].at).toISOString().slice(0, 10)
  self.postMessage({ type: "loaded", id: c.id, people, source: c.source, label: c.label, order: c.order?.order ?? "dmy", ambiguous: !!c.order?.ambiguous, firstDay, lastDay, records })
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
      else self.postMessage({ type: "choose", conversations: convs.map(c => ({ id: c.id, label: c.label, source: c.source, count: textCount(c) })).filter(c => c.count > 0).sort((x, y) => y.count - x.count).slice(0, 300) })
    } else if (msg.type === "pick") {
      if (msg.order) convs = readConversations(files, msg.order)
      const c = convs.find(x => x.id === msg.id)
      if (!c) throw new Error("That chat couldn’t be found. Try adding the file again.")
      use(c)
    } else if (msg.type === "build") {
      // Options: modes / moods / style are null when left to "Let AI decide".
      const { names_in_file, modes: pickedModes, moods: pickedMoods, style: pickedStyle, ...options } = msg.options
      all = cleanMessages(raws, names_in_file)
      const inRange = all.filter(m => m.day >= options.range[0] && m.day <= options.range[1])
      const sig = signals(inRange, names_in_file.length)
      const guess = decide(sig)
      const modes: Mode[] = pickedModes?.length ? pickedModes : guess.modes
      const moods: Mood[] = pickedMoods?.length ? pickedMoods : guess.moods
      const auto = { mode: !pickedModes?.length, mood: !pickedMoods?.length, by: "rules" as const }
      const recap: Recap = buildRecap(all, {
        ...options, mode: modes[0], modes, mood: moods[0], moods, style: pickedStyle ?? MOOD_STYLE[moods[0]],
        ...(auto.mode || auto.mood ? { auto } : {}), excluded: records - all.length,
      })
      if (!recap.stats.texts) throw new Error("No texts from the people you picked in that date range.")
      // Twice as many highlight candidates, for the optional AI check to choose from.
      const spare = findHighlights(inRange, recap.names, 3)
      // Slang candidates (frequent words + a few real messages) for the optional AI step,
      // plus the chat's signals (numbers only) when the AI is asked to decide.
      const slangInput = { ...slangCandidates(inRange, recap.names), ...(auto.mode || auto.mood ? { signals: sig } : {}) }
      self.postMessage({ type: "built", recap, slangInput, spare, vet: vetInput(spare, recap) })
    } else if (msg.type === "forget") {
      files = []; convs = []; raws = []; all = []; records = 0
    }
  } catch (err) {
    self.postMessage({ type: "error", error: err instanceof Error ? err.message : "Something went wrong reading that file." })
  }
}
