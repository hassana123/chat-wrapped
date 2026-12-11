import { test } from "node:test"
import assert from "node:assert/strict"
import { LINK_LIFETIME_MS, loadSealed, newSlug, purgeExpiredLinks, saveSealed, slugify, SEALED, SLUG } from "../lib/links.ts"
import { open, sealShort } from "../lib/seal.ts"

test("short link names come from the chat", () => {
  assert.equal(slugify("Lagos Crew 🔥"), "lagos-crew")
  assert.equal(slugify("Chioma and Débo"), "chioma-and-debo")
  assert.equal(slugify("🔥🔥"), "wrapped")
  const s = newSlug("Lagos Crew")
  assert.match(s, /^lagos-crew-[a-z0-9]{5}$/)
  assert.ok(SLUG.test(s))
  assert.ok(!SLUG.test("../etc/passwd"))
})

test("short links: stored part can't be opened without the key in the link", async () => {
  const recap = { v: 1, names: ["Ada", "Ben"], closing: "hi" } as never
  const { sealed, key } = await sealShort(recap)
  assert.ok(SEALED.test(sealed))
  assert.equal(key.length, 22) // 128-bit key, so the link stays short
  assert.deepEqual(await open(`${sealed}.${key}`), recap)
  await assert.rejects(open(sealed))
  const locked = await sealShort(recap, "raindrop")
  assert.equal(locked.key, "")
  assert.ok(SEALED.test(locked.sealed))
  assert.deepEqual(await open(locked.sealed, "raindrop"), recap)
  await assert.rejects(open(locked.sealed, "wrong"))
})

test("a share expires at exactly 24 hours and storage cleanup keeps fresh links", async t => {
  const oldUrl = process.env.SUPABASE_URL, oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  process.env.SUPABASE_URL = "https://example.invalid"
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key"
  t.after(() => {
    if (oldUrl === undefined) delete process.env.SUPABASE_URL
    else process.env.SUPABASE_URL = oldUrl
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY
    else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey
  })
  const created = Date.UTC(2026, 0, 1)
  let now = created
  t.mock.method(Date, "now", () => now)
  const objects = new Map<string, { body: string; created_at: string }>()
  t.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
    const name = input.split("/").at(-1)!
    if (input.includes("/object/list/")) {
      return Response.json([...objects].map(([name, { created_at }]) => ({ name, created_at })))
    }
    if (init?.method === "DELETE") {
      const { prefixes } = JSON.parse(String(init.body))
      for (const prefix of prefixes) objects.delete(prefix)
      return Response.json([])
    }
    if (init?.method === "POST") {
      objects.set(name, { body: String(init.body), created_at: new Date(now).toISOString() })
      return new Response(null, { status: 201 })
    }
    const item = objects.get(name)
    return item ? new Response(item.body, { headers: { "Last-Modified": new Date(item.created_at).toUTCString() } }) : new Response(null, { status: 404 })
  })

  const expiresAt = await saveSealed("ada-abcde", "k.encrypted")
  await saveSealed("unread-abcde", "p.salt.encrypted")
  objects.set("older-abcde.txt", { body: "k.encrypted", created_at: new Date(created).toISOString() })
  assert.equal(expiresAt, created + LINK_LIFETIME_MS)
  now = expiresAt - 1
  assert.deepEqual(await loadSealed("ada-abcde"), { sealed: "k.encrypted", expiresAt })
  assert.deepEqual(await loadSealed("older-abcde"), { sealed: "k.encrypted", expiresAt })
  now++
  assert.equal(await loadSealed("ada-abcde"), null)
  assert.equal(objects.has("ada-abcde.txt"), false)
  await saveSealed("fresh-abcde", "k.encrypted")
  assert.equal(await purgeExpiredLinks(), 2)
  assert.deepEqual([...objects.keys()], ["fresh-abcde.txt"])
})
