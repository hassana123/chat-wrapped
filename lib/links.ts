// Short links. The browser encrypts the Wrapped before it is sent here, and the
// key stays in the link's #fragment (never sent to a server), so what's stored
// can't be read by this server or by Supabase.
// In production the sealed Wrappeds live in a private Supabase Storage bucket
// (made on first use), read and written only with the server's service-role key.
// Locally, without Supabase settings, they go in the git-ignored .links/ folder.
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises"
import { join } from "node:path"

const BUCKET = process.env.WRAPPED_LINKS_BUCKET || "wrapped-links"
export const SLUG = /^[a-z0-9-]{1,48}-[a-z0-9]{5}$/
export const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000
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

export async function saveSealed(slug: string, sealed: string): Promise<number> {
  const expiresAt = Date.now() + LINK_LIFETIME_MS
  const body = `${expiresAt}\n${sealed}`
  const sb = supabase()
  if (!sb) {
    if (process.env.VERCEL) throw new Error("Short links need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.")
    await mkdir(join(process.cwd(), ".links"), { recursive: true })
    await writeFile(local(slug), body, { flag: "wx" })
    return expiresAt
  }
  const put = () => fetch(`${sb.url}/storage/v1/object/${BUCKET}/${slug}.txt`, { method: "POST", headers: { ...sb.headers, "Content-Type": "text/plain", "x-upsert": "false" }, body })
  let res = await put()
  if (!res.ok && /bucket not found/i.test(await res.clone().text())) {
    await fetch(`${sb.url}/storage/v1/bucket`, { method: "POST", headers: { ...sb.headers, "Content-Type": "application/json" }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) })
    res = await put()
  }
  if (!res.ok) throw new Error(`Storage answered with status ${res.status}.`)
  return expiresAt
}

async function removeStored(sb: NonNullable<ReturnType<typeof supabase>>, prefixes: string[]) {
  const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}`, {
    method: "DELETE", headers: { ...sb.headers, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes }),
  })
  if (!res.ok) throw new Error(`Storage cleanup answered with status ${res.status}.`)
}

export async function loadSealed(slug: string): Promise<{ sealed: string; expiresAt: number } | null> {
  if (!SLUG.test(slug)) return null
  const sb = supabase()
  const now = Date.now()
  try {
    const response = sb && await fetch(`${sb.url}/storage/v1/object/${BUCKET}/${slug}.txt`, { headers: sb.headers, cache: "no-store" })
    if (response && !response.ok) return null
    const text = (response ? await response.text() : await readFile(local(slug), "utf8")).trim()
    const newline = text.indexOf("\n")
    const sealed = newline < 0 ? text : text.slice(newline + 1)
    if (!SEALED.test(sealed)) return null
    const expiresAt = newline >= 0 ? Number(text.slice(0, newline)) : LINK_LIFETIME_MS + (
      response ? Date.parse(response.headers.get("Last-Modified") ?? "") : (await stat(local(slug))).mtimeMs
    )
    if (!Number.isFinite(expiresAt) || expiresAt > now + LINK_LIFETIME_MS) return null
    if (expiresAt <= Date.now()) {
      await (sb ? removeStored(sb, [`${slug}.txt`]) : unlink(local(slug))).catch(() => undefined)
      return null
    }
    return { sealed, expiresAt }
  } catch { return null }
}

/** Reclaim expired files that nobody reopened. The bucket is dedicated to share links. */
export async function purgeExpiredLinks() {
  const sb = supabase()
  if (!sb) return 0
  const cutoff = Date.now() - LINK_LIFETIME_MS
  const limit = 100
  let offset = 0, removed = 0
  while (true) {
    const res = await fetch(`${sb.url}/storage/v1/object/list/${BUCKET}`, {
      method: "POST", headers: { ...sb.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: "", limit, offset, sortBy: { column: "created_at", order: "asc" } }), cache: "no-store",
    })
    if (res.status === 404) return removed
    if (!res.ok) throw new Error(`Storage listing answered with status ${res.status}.`)
    const rows = await res.json() as { name: string; created_at: string | null }[]
    const expired = rows.filter(row => row.name.endsWith(".txt") && SLUG.test(row.name.slice(0, -4))
      && row.created_at && Date.parse(row.created_at) <= cutoff).map(row => row.name)
    if (expired.length) await removeStored(sb, expired)
    removed += expired.length
    if (rows.length < limit || rows.some(row => row.created_at && Date.parse(row.created_at) > cutoff)) return removed
    offset += rows.length - expired.length
  }
}
