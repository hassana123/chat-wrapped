import { purgeExpiredLinks } from "@/lib/links"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 })
  }
  const removed = await purgeExpiredLinks()
  return Response.json({ removed }, { headers: { "Cache-Control": "no-store" } })
}
