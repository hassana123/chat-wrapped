// Server-only access to the private Wrapped data (the chat export and the
// memory records). In production they live in the private "wrapped-private"
// bucket of the forFun Supabase project, read with the service-role key, which
// only exists on the server (never NEXT_PUBLIC_). Locally, without those
// settings, the files in data/ are used instead.
import { readFile } from "node:fs/promises"
import { join } from "node:path"

const BUCKET = process.env.WRAPPED_BUCKET || "wrapped-private"

export async function readPrivate(name: "_chat.txt" | "memories.json"): Promise<string | null> {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (url && key) {
    const res = await fetch(`${url.replace(/\/$/, "")}/storage/v1/object/${BUCKET}/${name}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    }).catch(() => null)
    return res?.ok ? await res.text() : null
  }
  try { return await readFile(join(/* turbopackIgnore: true */ process.cwd(), "data", name), "utf8") }
  catch { return null }
}
