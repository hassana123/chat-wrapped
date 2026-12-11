// YouTube / YouTube Music soundtrack links: a playlist or a single song.
export const playlistUrl = (list: string) => `https://music.youtube.com/playlist?list=${list}`
export const songUrl = (id: string) => `https://music.youtube.com/watch?v=${id}`
export type Soundtrack = { playlist?: string; song?: string; audio?: string }
export function audioUrl(input: string): string | undefined {
  try {
    const url = new URL(input)
    if (url.protocol === "https:" && !url.username && !url.password && /\.(?:mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(url.pathname)) return url.href
  } catch { /* Not a direct audio URL. */ }
}
/** Reads a YouTube or YouTube Music link to a playlist or to a single song. */
export function parseSoundtrack(input: string): Soundtrack | null {
  const s = input.trim()
  if (!s) return null
  const audio = audioUrl(s)
  if (audio) return { audio }
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { song: s }
  if (/^(?:PL|OL|RD|UU|FL|LL)[A-Za-z0-9_-]{10,62}$/.test(s)) return { playlist: s }
  let u: URL
  try { u = new URL(/^https?:/.test(s) ? s : "https://" + s) } catch { return null }
  if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)) return null
  const v = u.hostname.endsWith("youtu.be") ? u.pathname.slice(1, 12) : u.pathname.startsWith("/shorts/") ? u.pathname.slice(8, 19) : u.searchParams.get("v")
  const list = u.searchParams.get("list")
  if (u.pathname.startsWith("/playlist") && list) return { playlist: list }
  if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return { song: v }
  if (list) return { playlist: list }
  return null
}
