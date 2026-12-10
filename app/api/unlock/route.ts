import { COOKIE, cookieValue, keyMatches } from "@/lib/gate"

export const dynamic = "force-dynamic"

// Checks the key for /ours. A wrong key waits a moment before answering, to slow guessing.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null)
  const entered = String(form?.get("key") ?? "")
  // Relative redirects keep the visitor on the exact host they used (127.0.0.1 vs localhost), where the cookie lives.
  const https = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https"
  if (!keyMatches(entered)) {
    await new Promise(r => setTimeout(r, 800))
    return new Response(null, { status: 303, headers: { Location: "/ours?wrong=1", "Cache-Control": "no-store" } })
  }
  const secure = https ? "; Secure" : ""
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/ours",
      "Set-Cookie": `${COOKIE}=${cookieValue()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${60 * 60 * 24 * 30}${secure}`,
      "Cache-Control": "no-store",
    },
  })
}
