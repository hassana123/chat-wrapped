// Laughing, in several languages: haha, lol, jajaja (Spanish), jejeje, mdr / ptdr (French),
// kkkk (Portuguese), wkwk (Indonesian), ㅋㅋ (Korean), 555 (Thai), хаха (Russian), xD.
export const LAUGH_WORD = "a?ha(?:ha)+h?|lo+l|lmf?ao+|hehe+|kmt+|ja(?:ja)+j?|je(?:je)+|mdr+|ptdr+|xd+|k{4,}|wkwk\\w*|rs(?:rs)+"
export const LAUGH = new RegExp(`😂|🤣|💀|😹|ㅋ{2,}|ㅎ{2,}|(?:ха){2,}|\\b5{3,}\\b|\\b(?:${LAUGH_WORD})\\b`, "iu")
export const LAUGH_G = /😂|🤣|💀|😹/gu
export const LAUGH_TEXT_G = new RegExp(`ㅋ{2,}|ㅎ{2,}|(?:ха){2,}|\\b5{3,}\\b|\\b(?:${LAUGH_WORD})\\b`, "giu")
/** The reply opens with laughing ("Hahaha the suya was the proposal"): a reaction, even with words after it. */
export const LAUGH_FIRST = new RegExp(`^\\s*(?:😂|🤣|💀|😹|ㅋ{2,}|(?:ха){2,}|(?:${LAUGH_WORD})\\b)`, "iu")
/** How hard a text laughs: each laughing emoji, plus long "hahahaha"s count for more than a "lol". */
export const laughter = (t: string) => (t.match(LAUGH_G)?.length ?? 0) + (t.match(LAUGH_TEXT_G) ?? []).reduce((n, w) => n + 2 + Math.min(3, Math.floor(w.length / 6)), 0)

