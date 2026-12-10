import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { Metadata } from "next"
import { cookies } from "next/headers"
import { Lock } from "lucide-react"
import { COOKIE, unlocked } from "@/lib/gate"
import type { Memory } from "@/lib/story"
import Wrapped from "../wrapped"

// A private page: nothing about it (title included) is shown until the key is entered.
export async function generateMetadata(): Promise<Metadata> {
  const open = unlocked((await cookies()).get(COOKIE)?.value)
  return { title: open ? "Hassana × Assad · Dating Wrapped" : "Private", robots: { index: false, follow: false }, referrer: "no-referrer" }
}

type Row = { id: string; title: string; description: string; memory_date: string; media_urls?: string[]; thumbnail_url?: string }
const PUBLIC = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[^?#]+$/i

// Memory records retrieved read-only from the forFun Supabase project.
async function memories(): Promise<Memory[]> {
  try {
    const rows: Row[] = JSON.parse(await readFile(join(/* turbopackIgnore: true */ process.cwd(), "data", "memories.json"), "utf8"))
    return rows.map(r => {
      const media = [r.thumbnail_url, ...(r.media_urls ?? [])].filter((u): u is string => !!u && PUBLIC.test(u))
      return {
        id: r.id, title: r.title.trim(), date: r.memory_date, description: r.description.trim(),
        photos: [...new Set(media.filter(u => /\.(?:jpe?g|png|webp)$/i.test(u)))],
        videos: [...new Set(media.filter(u => /\.(?:mp4|mov)$/i.test(u)))],
      }
    }).sort((a, b) => a.date.localeCompare(b.date))
  } catch {
    return []
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ wrong?: string }> }) {
  if (unlocked((await cookies()).get(COOKIE)?.value)) return <Wrapped memories={await memories()} />
  const wrong = (await searchParams).wrong === "1"
  return (
    <main className="grid min-h-dvh place-items-center bg-plum px-6 text-center text-cream">
      <form method="post" action="/api/unlock" className="w-full max-w-xs">
        <Lock className="mx-auto text-gold" />
        <h1 className="display mt-4 text-3xl">This one’s private.</h1>
        <input name="key" type="password" autoFocus autoComplete="current-password" aria-label="Key" placeholder="Enter the key"
          className="field mt-6 text-center" required />
        <button type="submit" className="mt-3 w-full rounded-full bg-coral px-6 py-3.5 font-extrabold text-plum">Open</button>
        {wrong && <p role="alert" className="mt-3 text-sm text-coral">That’s not the key.</p>}
      </form>
    </main>
  )
}
