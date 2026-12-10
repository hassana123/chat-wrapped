import { cookies } from "next/headers"
import { COOKIE, unlocked } from "@/lib/gate"
import { gzipSync, strToU8 } from "fflate"
import { readPrivate } from "@/lib/private-data"

export const dynamic = "force-dynamic"

// Serves the chat export to the /ours recap's own worker, only after the key
// has been entered (valid unlock cookie) and only to this site's own pages.
export async function GET(request: Request) {
  const sameOrigin = request.headers.get("sec-fetch-site") === "same-origin"
  const open = unlocked((await cookies()).get(COOKIE)?.value)
  if (!open || !sameOrigin || request.headers.get("x-wrapped") !== "worker") return new Response(null, { status: 404 })
  const text = await readPrivate("_chat.txt")
  if (text === null) return new Response(null, { status: 404 })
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
