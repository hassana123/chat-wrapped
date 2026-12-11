import { test } from "node:test"
import assert from "node:assert/strict"
import { newSlug, slugify, SEALED, SLUG } from "../lib/links.ts"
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
