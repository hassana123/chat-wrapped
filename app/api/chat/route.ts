import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { cookies } from "next/headers"
import { COOKIE, unlocked } from "@/lib/gate"

export const dynamic = "force-dynamic"

// Serves _chat.txt to the /ours recap's own worker: on this computer only, and only after the key has been entered.
export async function GET(request: Request) {
  const host = request.headers.get("host") ?? ""
  const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
  const sameOrigin = request.headers.get("sec-fetch-site") === "same-origin"
  const open = unlocked((await cookies()).get(COOKIE)?.value)
  if (!open || !loopback || !sameOrigin || request.headers.get("x-wrapped") !== "worker") return new Response(null, { status: 404 })
  try {
    const text = await readFile(join(/* turbopackIgnore: true */ process.cwd(), "data", "_chat.txt"), "utf8")
    return new Response(text, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
