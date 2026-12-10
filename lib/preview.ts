// Soundtrack preview timing, shared by the player and its tests.
export const PREVIEW_MS = 60_000
export const FADE_MS = 4_000

/** Volume multiplier (0–1) for a given amount of playback: full, then a linear fade over the last 4 s. */
export const fadeLevel = (elapsed: number) => Math.max(0, Math.min(1, (PREVIEW_MS - elapsed) / FADE_MS))

/** Advances the preview clock. Only time spent playing counts; paused or buffering time is ignored. */
export function tick(elapsed: number, dt: number, playing: boolean) {
  const next = playing ? elapsed + dt : elapsed
  return { elapsed: next, volume: fadeLevel(next), advance: next >= PREVIEW_MS }
}
