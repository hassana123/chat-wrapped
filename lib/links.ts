// Short links. The browser encrypts the Wrapped before it is sent here, and the
// key stays in the link's #fragment (never sent to a server), so what's stored
// can't be read by this server or by Supabase.
// In production the sealed Wrappeds live in a private Supabase Storage bucket
// (made on first use), read and written only with the server's service-role key.
// Locally, without Supabase settings, they go in the git-ignored .links/ folder.
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

const BUCKET = process.env.WRAPPED_LINKS_BUCKET || "wrapped-links"
export const SLUG = /^[a-z0-9-]{1,48}-[a-z0-9]{5}$/
/** What a sealed Wrapped looks like: "k.<data>" or "p.<salt>.<data>", base64url. */
export const SEALED = /^(?:k\.[A-Za-z0-9_-]+|p\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/

/** "Lagos Crew 🔥" → "lagos-crew". Accents are kept as plain letters; anything else becomes a dash. */
export function slugify(name: string) {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "wrapped"
}
export function newSlug(name: string) {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789"
  const tail = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => abc[b % abc.length]).join("")
  return `${slugify(name)}-${tail}`
}

function supabase() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "")
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
  return url && key ? { url, headers: { apikey: key, Authorization: `Bearer ${key}` } } : null
}
const local = (slug: string) => join(/* turbopackIgnore: true */ process.cwd(), ".links", `${slug}.txt`)

export async function saveSealed(slug: string, sealed: string): Promise<void> {
  const sb = supabase()
  if (!sb) {
    if (process.env.VERCEL) throw new Error("Short links need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.")
    await mkdir(join(process.cwd(), ".links"), { recursive: true })
    await writeFile(local(slug), sealed, { flag: "wx" })
    return
  }
  const put = () => fetch(`${sb.url}/storage/v1/object/${BUCKET}/${slug}.txt`, { method: "POST", headers: { ...sb.headers, "Content-Type": "text/plain", "x-upsert": "false" }, body: sealed })
  let res = await put()
  if (!res.ok && /bucket not found/i.test(await res.clone().text())) {
    await fetch(`${sb.url}/storage/v1/bucket`, { method: "POST", headers: { ...sb.headers, "Content-Type": "application/json" }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) })
    res = await put()
  }
  if (!res.ok) throw new Error(`Storage answered with status ${res.status}.`)
}

export async function loadSealed(slug: string): Promise<string | null> {
  if (!SLUG.test(slug)) return null
  const sb = supabase()
  if (!sb) return readFile(local(slug), "utf8").catch(() => null)
  const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}/${slug}.txt`, { headers: sb.headers, cache: "no-store" }).catch(() => null)
  if (!res?.ok) return null
  const text = (await res.text()).trim()
  return SEALED.test(text) ? text : null
}
