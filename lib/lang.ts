// Language help that works without knowing the chat's language in advance. Chats mix
// English, Nigerian Pidgin, Yoruba, French, Spanish and Portuguese in one thread, so these
// are plain word sets that apply together: function words that can't make a phrase
// memorable, and the ways a question is asked without (or besides) a question mark.

/** Grammar words and fillers. A phrase made only of these ("i dey", "je suis") is not a running joke. */
export const FUNCTION_WORDS = new Set((
  // Nigerian Pidgin
  "dey don na wey wan una dem abeg sha shey abi biko jare naa oo ooo oga e i-dey " +
  // Yoruba (common particles, plain and with tone marks stripped)
  "ni ti o ko ni ba to se sè mo mi wa lo ma kò kí ki ń n ṣe " +
  // French
  "je tu il elle nous vous ils elles le la les un une des du de et est pas ne que qui en dans pour sur avec ce ca ça se sa son mon ma mes tes ses au aux suis es sommes etes êtes sont " +
  // Spanish
  "yo el los las una de que y es no me te se lo con para por mi tu su al del soy eres somos son estoy esta está " +
  // Portuguese
  "eu ele ela nós vocês eles um uma do da dos das em com por para que e é não me te se meu minha " +
  // Hinglish
  "hai hain ho tha thi kya ki ka ke ko se me mein par bhi nahi"
).split(" ").filter(Boolean))

/** Short answers and pleasantries in these languages that every chat is full of. */
export const COMMON_PHRASE = /^(?:(?:i am|i'm|im) (?:on my way|feeling|coming|home|here|fine|good|tired|okay)|(?:how are )?things(?: on your end)?|are things on your end|i (?:dey|don|know right|swear|forgot)|e (?:don|dey)|no wahala|wetin dey|how far|how body|bonjour|salut|ça va|merci|oui|non|hola|gracias|buenos d[ií]as|buenas noches|obrigad[oa]|ol[aá]|bom dia|namaste|theek hai)$/

/**
 * A question, with or without a "?": the usual marks (also ¿ ？ ؟), and the tags that turn a
 * statement into a question in Pidgin and Nigerian English ("you don chop abi", "e don reach ba").
 */
export function isQuestion(text: string): boolean {
  if (/[?？؟¿]/.test(text)) return true
  return /\b(?:abi|shey|ba)\s*[.!]*\s*$/i.test(text) || /^\s*(?:shey|abi|wetin|wetin|how far|abeg wetin|est-ce que|qu'est-ce|pourquoi|d[oó]nde|por qu[eé]|c[oó]mo|cu[aá]ndo|quando|onde|como)\b/i.test(text)
}
