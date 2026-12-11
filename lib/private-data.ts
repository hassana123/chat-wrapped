// Server-only access to the private Wrapped data (the chat export and the
// memory records). In production they live in the private "wrapped-private"
// bucket of the forFun Supabase project, read with the service-role key, which
// only exists on the server (never NEXT_PUBLIC_). Locally, without those
// settings, the files in data/ are used instead.
import { readFile } from "node:fs/promises"
import { join } from "node:path"

const BUCKET = process.env.WRAPPED_BUCKET || "wrapped-private"
type Name = "_chat.txt" | "memories.json"

/** The file's text, or a plain-English reason it couldn't be read (never includes secrets). */
export async function readPrivateWhy(name: Name): Promise<{ text: string } | { why: string }> {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "")
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
  if (url || key) {
    if (!url) return { why: "SUPABASE_URL is not set on the server." }
    if (!key) return { why: "SUPABASE_SERVICE_ROLE_KEY is not set on the server." }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return { why: "SUPABASE_URL should look like https://xxxx.supabase.co (no path after it)." }
    let res: Response
    try {
      res = await fetch(`${url}/storage/v1/object/${BUCKET}/${name}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" })
    } catch {
      return { why: "The server couldn’t reach Supabase." }
    }
    if (res.ok) return { text: await res.text() }
    if (res.status === 400 || res.status === 404) return { why: `Supabase couldn’t find ${name} in the “${BUCKET}” bucket, or SUPABASE_SERVICE_ROLE_KEY is wrong (status ${res.status}).` }
    if (res.status === 401 || res.status === 403) return { why: `Supabase refused the key: check SUPABASE_SERVICE_ROLE_KEY is the service_role key (status ${res.status}).` }
    return { why: `Supabase answered with status ${res.status}.` }
  }
  try { return { text: await readFile(join(/* turbopackIgnore: true */ process.cwd(), "data", name), "utf8") } }
  catch { return { why: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set on the server (and there is no local data/ folder)." } }
}

export async function readPrivate(name: Name): Promise<string | null> {
  const r = await readPrivateWhy(name)
  return "text" in r ? r.text : null
}
