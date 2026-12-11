// Private links. The Wrapped (numbers + the highlights the maker kept, never
// the chat) is compressed and encrypted in the browser with AES-GCM, and the
// result goes in the URL *fragment* (after #). Browsers never send the
// fragment to a server, so no server ever receives or stores the Wrapped.
// Without a passcode the key travels in the fragment too; with a passcode the
// key is derived from it (PBKDF2) and the link alone can't open it.
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate"
import type { Recap } from "./generic"

const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))

async function passKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", strToU8(pass.normalize("NFC")), "PBKDF2", false, ["deriveKey"])
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310_000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
}

/** Returns the fragment (without "#"). Format: k.<iv+ciphertext>.<key>  or  p.<salt>.<iv+ciphertext> */
export async function seal(recap: Recap, pass?: string, keyBytes = 32): Promise<string> {
  const data = deflateSync(strToU8(JSON.stringify(recap)), { level: 9 })
  const iv = rand(12)
  let key: CryptoKey, tail: string, head: string
  if (pass) { const salt = rand(16); key = await passKey(pass, salt); head = `p.${b64(salt)}`; tail = "" }
  else {
    const raw = rand(keyBytes)
    key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"])
    head = "k"; tail = `.${b64(raw)}`
  }
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data))
  const body = new Uint8Array(iv.length + ct.length); body.set(iv); body.set(ct, iv.length)
  return `${head}.${b64(body)}${tail}`
}

export const needsPass = (frag: string) => frag.startsWith("p.")

/**
 * For short links: the encrypted Wrapped to store, and the key for the link's
 * #fragment (128-bit, so the link stays short). With a passcode there's no key in
 * the link at all. open(`${sealed}.${key}`) or open(sealed, pass) reads it back.
 */
export async function sealShort(recap: Recap, pass?: string): Promise<{ sealed: string; key: string }> {
  const frag = await seal(recap, pass, 16)
  if (pass) return { sealed: frag, key: "" }
  const i = frag.lastIndexOf(".")
  return { sealed: frag.slice(0, i), key: frag.slice(i + 1) }
}

export async function open(frag: string, pass?: string): Promise<Recap> {
  const parts = frag.split(".")
  let key: CryptoKey, body: Uint8Array
  if (parts[0] === "p") {
    if (!pass) throw new Error("passcode")
    key = await passKey(pass, unb64(parts[1])); body = unb64(parts[2])
  } else if (parts[0] === "k" && parts.length === 3) {
    key = await crypto.subtle.importKey("raw", unb64(parts[2]), "AES-GCM", false, ["decrypt"]); body = unb64(parts[1])
  } else throw new Error("link")
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: body.subarray(0, 12) }, key, body.subarray(12))
  const recap = JSON.parse(strFromU8(inflateSync(new Uint8Array(plain)))) as Recap
  if (recap.v !== 1) throw new Error("version")
  return recap
}
