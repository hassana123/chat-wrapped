// Runs in a Web Worker: fetches the private archive from this machine's own
// server, analyses it and posts back numbers plus the curated excerpts only.
import { analyze } from "./analyze.ts"

self.onmessage = async () => {
  try {
    const res = await fetch("/api/chat", { cache: "no-store", headers: { "x-wrapped": "worker" } })
    if (!res.ok) throw new Error("_chat.txt could not be read from this computer.")
    const stats = analyze(await res.text())
    if (!stats.relationship.texts) throw new Error("No texts between Hassana and Assad were found in _chat.txt.")
    self.postMessage({ stats })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "The recap could not be prepared." })
  }
}
