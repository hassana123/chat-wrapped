// The key for /ours, checked on the server. The key itself lives in
// .env.local (WRAPPED_KEY), never in the code the browser downloads.
// Unlocking sets an httpOnly cookie holding an HMAC of the key, so the cookie
// is useless without the key and stops working if the key is changed.
import { createHmac, timingSafeEqual } from "node:crypto"

export const COOKIE = "ours"
const key = () => process.env.WRAPPED_KEY ?? ""
const token = () => createHmac("sha256", key()).update("wrapped-ours-v1").digest("base64url")
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** True when the entered key matches. Fails closed if no key is configured. */
export const keyMatches = (entered: string) => !!key() && same(entered.trim(), key())
export const cookieValue = () => token()
/** True when the request carries a valid unlock cookie. */
export const unlocked = (value: string | undefined) => !!key() && !!value && same(value, token())
