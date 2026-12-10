// The generator's worker. The chat file is read and analysed here, in the
// viewer's own browser; it's never uploaded, stored or sent anywhere. Only the
// numbers and the chosen highlights leave this worker.
import { unzipSync, strFromU8 } from "fflate"
import { cleanMessages, detectOrder, parseExport, senders, type DateOrder, type Msg, type Raw } from "./whatsapp.ts"
import { buildRecap, type Recap } from "./generic.ts"

let raws: Raw[] = []
let all: Msg[] = []
let records = 0

function readFile(name: string, buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf)
  if (/\.zip$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    // Only the chat text is unpacked; photos and voice notes are ignored.
    const files = unzipSync(bytes, { filter: f => /\.txt$/i.test(f.name) && !f.name.startsWith("__MACOSX") })
    const names = Object.keys(files).sort((a, b) => (/_chat\.txt$|whatsapp chat/i.test(b) ? 1 : 0) - (/_chat\.txt$|whatsapp chat/i.test(a) ? 1 : 0) || files[b].length - files[a].length)
    if (!names.length) throw new Error("That zip has no chat .txt file inside. Export the chat from WhatsApp again, or pick the .txt file.")
    return strFromU8(files[names[0]])
  }
  return new TextDecoder("utf-8").decode(bytes)
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data
  try {
    if (msg.type === "load") {
      const text = readFile(msg.name, msg.buffer)
      const { order, ambiguous } = detectOrder(text)
      raws = parseExport(text, msg.order ?? order)
      records = raws.length
      if (!raws.length) throw new Error("This doesn’t look like a WhatsApp export. In WhatsApp, open the chat → ⋮ or the name → More → Export chat → Without media.")
      const people = senders(raws)
      if (people.length < 2) throw new Error("Only one person sends texts in this file, so there’s nothing to compare.")
      const firstDay = new Date(raws[0].at).toISOString().slice(0, 10)
      const lastDay = new Date(raws[raws.length - 1].at).toISOString().slice(0, 10)
      self.postMessage({ type: "loaded", people, order: msg.order ?? order, ambiguous, firstDay, lastDay, records })
    } else if (msg.type === "build") {
      all = cleanMessages(raws, msg.options.names_in_file)
      const { names_in_file, ...options } = msg.options
      void names_in_file
      const recap: Recap = buildRecap(all, { ...options, excluded: records - all.length })
      if (!recap.stats.texts) throw new Error("No texts between those two people in that date range.")
      self.postMessage({ type: "built", recap })
    } else if (msg.type === "forget") {
      raws = []; all = []; records = 0
    }
  } catch (err) {
    self.postMessage({ type: "error", error: err instanceof Error ? err.message : "Something went wrong reading that file." })
  }
}
