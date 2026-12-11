import { cookies } from "next/headers"
import { COOKIE, unlocked } from "@/lib/gate"
import { gzipSync, strToU8 } from "fflate"
import { readPrivateWhy } from "@/lib/private-data"

export const dynamic = "force-dynamic"

// Serves the chat export to the /ours recap's own worker, only after the key
// has been entered (valid unlock cookie) and only to this site's own pages.
export async function GET(request: Request) {
  const sameOrigin = request.headers.get("sec-fetch-site") === "same-origin"
  const open = unlocked((await cookies()).get(COOKIE)?.value)
  if (!open) return new Response("The key has expired on this device. Reload the page and enter it again.", { status: 403 })
  if (!sameOrigin || request.headers.get("x-wrapped") !== "worker") return new Response(null, { status: 404 })
  // Only someone who has entered the key gets here, so it is safe to say what went wrong (never any secret).
  const read = await readPrivateWhy("_chat.txt")
  if ("why" in read) return new Response(read.why, { status: 503, headers: { "Cache-Control": "no-store" } })
  const text = read.text
  // Sent gzip-compressed (about 1 MB instead of 5) to stay well under hosting response limits; the worker unpacks it.
  return new Response(gzipSync(strToU8(text), { level: 6 }), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
