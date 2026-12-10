export const PLAYLIST = "PLiicZl67lD1CIB0EtZm9yo6hmRGVqcKIq"
export const PLAYLIST_URL = "https://music.youtube.com/playlist?list=" + PLAYLIST
export const CLOSING = "September 10, 2025 was not the end of a talking stage. It was the beginning of our story."

export type Memory = { id: string; title: string; date: string; description: string; photos: string[]; videos: string[] }

export const LETTER = `Dear Assad,

Fifteen months, and not a single day without a text. You'd call that a streak. I call it you, showing up.

I love how patient you are: with my moods, my double texts and my many "okay"s. You told me you're so patient you're practically in a hospital. That joke wasn't funny either. The patience is real, though, and I see it.

I love your wit, the way you turn anything into a bit. Your actual jokes are another matter. I'll keep saying "not funny", you'll keep sending 😂😂😂, and somehow that's our system.

You're the night shift, I'm the morning shift. You ask the questions, I say "Nawa". Our relationship is different because we are different, and I wouldn't change that.

Here's to our next chapter.

Hassana`

const utc = (d: string | number) => new Date(typeof d === "string" && d.length === 10 ? d + "T00:00:00Z" : d)
export const fmt = (n: number) => new Intl.NumberFormat("en-GB").format(n)
export const longDate = (d: string | number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(utc(d))
export const shortDate = (d: string | number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(utc(d))
export const monthName = (m: string, style: "long" | "short" = "long") => new Intl.DateTimeFormat("en-GB", { month: style, year: "numeric", timeZone: "UTC" }).format(utc(m + "-01"))
export const weekday = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(utc(d))
export const clock = (at: number) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(new Date(at)).replace(" ", "\u202f")
export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`
export const pct = (a: number, b: number) => Math.round((a / (a + b)) * 100)
