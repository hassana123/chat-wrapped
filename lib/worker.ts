// Runs in a Web Worker: fetches the private archive from this machine's own
// server, analyses it and posts back numbers plus the curated excerpts only.
import { gunzipSync, strFromU8 } from "fflate"
import { analyze, OFFICIAL, END } from "./analyze.ts"
import { oursRecap } from "./ours-card.ts"

self.onmessage = async () => {
  try {
    const res = await fetch("/api/chat", { cache: "no-store", headers: { "x-wrapped": "worker" } })
    if (!res.ok) throw new Error(`The chat couldn’t be loaded. ${res.status === 404 ? "Try reloading the page." : (await res.text()).slice(0, 300)}`)
    const raw = strFromU8(gunzipSync(new Uint8Array(await res.arrayBuffer())))
    const stats = analyze(raw)
    if (!stats.relationship.texts) throw new Error("No texts between Hassana and Assad were found in _chat.txt.")
    // Numbers for the stats cards: counted from the same chat and the same dates.
    self.postMessage({ stats, recap: oursRecap(raw, OFFICIAL, END) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "The recap could not be prepared." })
  }
}
