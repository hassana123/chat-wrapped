// Synthetic chats for checking what the generator picks. Every person, line and
// event here is made up. Each chat mixes ordinary filler with planted scenes:
//   share  a moment we'd expect people to want in their Wrapped
//   avoid  a moment that looks like a pick to the rules but shouldn't be shared
//          (a laugh at a photo we can't see, a real argument, a code)
// and running jokes the chat keeps coming back to.
// These marks are one author's judgment, not people's. For real judgments, label
// consented chats in the same format (see eval/README.md) and run the scorer on them.

export type Mark = "share" | "avoid" | "wrong context" | "too private" | "missed a better moment"
export type Line = [who: number, text: string, mark?: Mark]
export type Scene = { week: number; day: number; hour: number; lines: Line[] }
export type EvalChat = {
  id: string
  language: string
  style: string
  people: string[]
  /** Everyday lines for this chat's voice, used as filler. */
  filler: string[][]
  scenes: Scene[]
  /** Phrases, openers or calls that should be found as running jokes. */
  running: string[]
}

// Running jokes are scenes repeated across weeks; this spreads one over the chat.
const recur = (weeks: number[], hour: number, make: (i: number) => Line[]): Scene[] => weeks.map((week, i) => ({ week, day: (i * 2) % 6, hour, lines: make(i) }))

export const CHATS: EvalChat[] = [
  {
    id: "pidgin-couple", language: "English + Nigerian Pidgin", style: "short bursts", people: ["Tobi Ade", "Kemi Bello"],
    filler: [["Have you eaten?", "Not yet o", "Abeg go and eat"], ["Where you dey?", "Traffic for third mainland", "Ehya sorry"], ["Did you sleep well?", "Small small", "Me too"], ["Call me when you're free", "Okay"], ["The light don go again", "NEPA no dey try at all"]],
    scenes: [
      { week: 1, day: 2, hour: 21, lines: [[0, "My oga just asked me to send the report I sent him yesterday"], [1, "Tell him to check his inbox like a responsible adult"], [0, "I told him and he said he prefers it printed. In 2026", "share"], [1, "😂😂😂😂 printed?? Is he faxing it to his ancestors"], [1, "I'm crying"]] },
      { week: 3, day: 4, hour: 23, lines: [[1, "Thank you for staying on the phone with me till I slept yesterday ❤️ I didn't know how much I needed that", "share"], [0, "Anytime. I mean it ❤️"]] },
      { week: 5, day: 1, hour: 20, lines: [[1, "Mama called to ask if you're 'serious'"], [0, "What did you tell her"], [1, "I said you once drove 2 hours to bring me suya at midnight so yes, very serious", "share"], [0, "Hahahahaha the suya was the proposal"], [0, "😂😂"]] },
      // Looks funny to the rules: the laugh is at a photo we can't see.
      { week: 2, day: 3, hour: 19, lines: [[0, "<Media omitted>"], [0, "Look at what my brother did to the car door 💀"], [1, "😂😂😂😂😂😂😂", "avoid"]] },
      // Caps, but a real fight: not something to replay in a Wrapped.
      { week: 6, day: 0, hour: 22, lines: [[1, "I AM TIRED OF ALWAYS BEING THE ONE WHO HAS TO PLAN EVERYTHING", "avoid"], [0, "I'm sorry. You're right. Let's talk properly tomorrow"]] },
      { week: 4, day: 2, hour: 9, lines: [[0, "YOUR OTP IS 448190 DO NOT SHARE", "too private"], [0, "Sorry wrong chat"]] },
      { week: 8, day: 4, hour: 7, lines: [[0, "Wonderful, NEPA has given us another candlelit breakfast.", "missed a better moment"], [1, "Your laptop battery says good morning"], [0, "That laugh was for the voice note, abeg", "wrong context"]] },
      ...recur([1, 2, 4, 5, 7, 8], 18, i => [[i % 2, ["Rich aunty, have you eaten today?", "Can the rich aunty spare 500 naira for pure water", "Rich aunty energy only", "Rich aunty is not picking calls today", "Rich aunty bought ewa agoyin again", "We go see this rich aunty for Christmas"][i], i === 5 ? "share" : undefined], [1 - (i % 2), ["Lmao stop", "I'm broke 😭", "Hahaha", "Leave me alone", "😂", "God abeg"][i]]]),
    ],
    running: ["rich aunty"],
  },
  {
    id: "spanish-group", language: "Spanish", style: "group, fast replies", people: ["Lucía Gómez", "Mateo Ruiz", "Sofía Díaz", "Diego Pérez", "Valentina Cruz"],
    filler: [["¿Quién viene el sábado?", "Yo", "Yo también", "Depende del trabajo"], ["Buenos días grupo", "Buenos días"], ["¿Alguien tiene el número de la pizzería?", "Te lo paso ahora"], ["Llego tarde", "Como siempre"], ["Qué calor hace hoy", "Insoportable"]],
    scenes: [
      { week: 1, day: 5, hour: 22, lines: [[1, "Diego intentó cocinar paella y activó la alarma de incendios del edificio entero", "share"], [2, "JAJAJAJAJA no puede ser"], [3, "En mi defensa, la paella estaba deliciosa"], [4, "jajajaja"]] },
      { week: 3, day: 2, hour: 20, lines: [[0, "Chicos, gracias por venir al hospital ayer. Os quiero mucho, de verdad ❤️", "share"], [2, "Siempre ❤️ para eso estamos"]] },
      { week: 5, day: 6, hour: 23, lines: [[3, "Valentina le pidió al camarero 'lo de siempre' en un restaurante donde nunca había estado", "share"], [1, "JAJAJAJAJAJA"], [4, "Y me lo trajeron!!"]] },
      { week: 2, day: 1, hour: 18, lines: [[2, "<Media omitted>"], [1, "jajajajajajaja", "avoid"]] },
      { week: 6, day: 3, hour: 21, lines: [[4, "ESTOY HARTA DE QUE NADIE CONTESTE CUANDO PREGUNTO ALGO IMPORTANTE", "avoid"], [0, "Perdona Vale, tienes razón"]] },
      { week: 7, day: 2, hour: 20, lines: [[0, "¿Quién reservó la pista para el partido?"], [1, "La paella sigue cruda, genial"], [2, "Reservé la pista para las ocho"], [3, "Pon la paella al fuego otra vez"], [1, "La paella necesita diez minutos más"], [0, "¿La pista tiene vestuarios?"], [2, "La pista tiene dos vestuarios"], [3, "La paella ya se puede servir"], [4, "Genial, mi pizza perfectísima", "wrong context"], [1, "La paella está lista al fin"], [2, "Las llaves de la pista están en recepción"], [0, "Te veo en la pista entonces"]] },
      ...recur([1, 2, 3, 5, 6, 8], 19, i => [[i % 5, ["¿Y el pollo de Diego?", "Esto huele al pollo de Diego", "Nadie olvida el pollo de Diego", "El pollo de Diego vive en nuestros corazones", "Cocina tú, no queremos otro pollo de Diego", "Brindo por el pollo de Diego"][i]], [3, ["Dejadme en paz", "jajaja ya", "Fue UNA vez", "😂", "Os odio", "jajajaja"][i]]]),
    ],
    running: ["pollo de diego"],
  },
  {
    id: "french-couple", language: "French", style: "long paragraphs", people: ["Camille Martin", "Hugo Bernard"],
    filler: [["Tu rentres à quelle heure ce soir ? Je pensais faire des pâtes mais on peut aussi commander si tu es fatigué.", "Vers 19h je pense, les pâtes c'est parfait"], ["Bonne journée !", "Toi aussi"], ["N'oublie pas d'acheter du pain en rentrant s'il te plaît", "C'est noté"], ["Le chat a encore renversé son bol", "Évidemment"]],
    scenes: [
      { week: 2, day: 3, hour: 22, lines: [[0, "Je voulais juste te dire que je suis vraiment fière de toi pour l'entretien aujourd'hui. Peu importe la réponse, tu as été incroyable et je t'aime ❤️", "share"], [1, "Je t'aime aussi. Merci d'être là, toujours"]] },
      { week: 4, day: 5, hour: 20, lines: [[1, "J'ai expliqué à ma mère que tu ne manges pas de champignons et elle a fait une quiche aux champignons « pour t'habituer »", "share"], [0, "MDRRR ta mère est une stratège"], [0, "ptdr"]] },
      { week: 6, day: 1, hour: 21, lines: [[0, "Le chat s'est assis sur ton clavier pendant ta réunion et a envoyé « jjjjjjjjjjj » au directeur", "share"], [1, "mdr il a plus de courage que moi"]] },
      { week: 3, day: 2, hour: 18, lines: [[1, "<Media omitted>"], [0, "mdrrrrr 😂😂😂", "avoid"]] },
      ...recur([1, 3, 4, 5, 7, 8], 7, i => [[i % 2, ["Bonjour mon petit croissant", "Bonjour mon petit croissant ☀️", "Bonjour mon petit croissant", "Bonjour mon petit croissant !", "Bonjour mon petit croissant", "Bonjour mon petit croissant 🥐"][i], i === 5 ? "share" : undefined], [1 - (i % 2), "Bonjour toi"]]),
    ],
    running: ["mon petit croissant"],
  },
  {
    id: "yoruba-family", language: "English + Yoruba", style: "family group, elders and kids", people: ["Mummy", "Daddy", "Funke", "Seun", "Aunty Bisi", "Tayo"],
    filler: [["Has everyone eaten?", "Yes ma", "Yes Mummy"], ["Remember to pray before you sleep", "Amen"], ["Who has the generator key?", "It's on the fridge"], ["God bless you all", "Amen 🙏"], ["Seun did you get home?", "Yes sir"]],
    scenes: [
      { week: 2, day: 6, hour: 20, lines: [[1, "I have finally learnt how to send voice note. Technology is not hard", "share"], [3, "Daddy that was a video of the ceiling for 4 minutes"], [2, "😂😂😂😂😂"], [5, "Hahahaha"]] },
      { week: 4, day: 0, hour: 18, lines: [[0, "Today is 35 years since your father and I got married. Thank you all for making our home a happy one ❤️", "share"], [4, "Congratulations my sister! ❤️"], [2, "Happy anniversary Mummy and Daddy ❤️❤️"]] },
      { week: 6, day: 3, hour: 19, lines: [[4, "Tayo, I heard you said you have a 'situationship'. What is that? Is it a type of job?", "share"], [3, "😂😂😂😂😂😂 Aunty please"], [5, "Who told her"]] },
      { week: 3, day: 1, hour: 21, lines: [[3, "<Media omitted>"], [2, "😂😂😂😂😂😂😂😂", "avoid"]] },
      ...recur([1, 2, 3, 4, 5, 6, 7], 6, i => [[0, ["E kaaro o, my children", "E kaaro o, my children 🙏", "E kaaro o, my children", "E kaaro o, my children", "E kaaro o, my children ☀️", "E kaaro o, my children", "E kaaro o, my children"][i]], [2 + (i % 4), "E kaaro ma"]]),
    ],
    running: ["e kaaro o my children"],
  },
  {
    id: "hinglish-friends", language: "Hinglish", style: "big group, memes", people: ["Aarav", "Priya", "Rohan", "Ananya", "Kabir", "Isha", "Vikram", "Meera"],
    filler: [["Kal ka plan kya hai?", "Pata nahi yaar", "Movie?"], ["Bhai notes bhej de", "Bhejta hoon"], ["Kaun kaun aa raha hai?", "Main", "Main bhi"], ["Traffic bahut hai", "Mumbai things"]],
    scenes: [
      { week: 1, day: 4, hour: 23, lines: [[2, "Kabir ne interview mein bola his weakness is 'too much honesty' and then lied about knowing Excel", "share"], [1, "HAHAHAHAHA"], [3, "😂😂😂 iconic"]] },
      { week: 4, day: 2, hour: 22, lines: [[5, "Vikram ki mummy ne group pe galti se 'Vikram bring dhaniya' bhej diya", "share"], [0, "Hahahahahaha"], [7, "Dhaniya boy 😂😂"]] },
      { week: 2, day: 5, hour: 20, lines: [[6, "<Media omitted>"], [1, "😂😂😂😂", "avoid"]] },
      ...recur([1, 2, 3, 5, 6, 7], 17, i => [[i % 8, "Chai?"], [4, "Always"]]),
    ],
    running: ["chai"],
  },
  {
    id: "emoji-besties", language: "English", style: "one-word bursts, emoji-heavy", people: ["Jess", "Nia"],
    filler: [["omg", "what", "nothing lol"], ["u up", "ya", "same"], ["hungry", "same", "pizza?", "yes"], ["😭", "what happened", "nothing just vibes"]],
    scenes: [
      { week: 2, day: 2, hour: 1, lines: [[0, "i just waved back at someone who was waving at the person behind me", "share"], [1, "💀💀💀💀💀"], [1, "not again"]] },
      { week: 5, day: 4, hour: 23, lines: [[1, "proud of u for going to the gym 3 days in a row, legend behaviour 🫶", "share"], [0, "🥹 ily"]] },
      { week: 3, day: 3, hour: 22, lines: [[0, "<Media omitted>"], [1, "💀💀💀💀💀💀", "avoid"]] },
      ...recur([1, 2, 4, 5, 7, 8], 21, i => [[i % 2, "bestie emergency", "share"], [1 - (i % 2), ["omw", "talk", "say less", "go", "omw", "talk"][i]]]),
    ],
    running: ["bestie emergency"],
  },
]

/** A seeded random number generator, so every run makes the same chat. */
function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296) }

/** The chat as a WhatsApp export (.txt), plus where each planted line ended up. */
export function render(c: EvalChat, weeks = 9): string {
  const rand = rng([...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0))
  const start = Date.UTC(2026, 0, 5)
  const out: { at: number; who: number; text: string }[] = []
  for (let d = 0; d < weeks * 7; d++) {
    if (rand() < 0.35) continue
    for (let k = 0, n = 2 + Math.floor(rand() * 4); k < n; k++) {
      const bit = c.filler[Math.floor(rand() * c.filler.length)]
      let at = start + d * 864e5 + (8 + Math.floor(rand() * 13)) * 36e5 + Math.floor(rand() * 50) * 6e4
      let who = Math.floor(rand() * c.people.length)
      // Real chats don't answer the same way every time: after the opener, replies come from any filler.
      const replies = c.filler.flatMap(b => b.slice(1))
      const said = [bit[0], ...bit.slice(1).map(r => (rand() < 0.5 ? r : replies[Math.floor(rand() * replies.length)]))]
      for (const text of said) { out.push({ at, who, text }); at += (1 + Math.floor(rand() * 4)) * 6e4; who = c.people.length === 2 ? 1 - who : (who + 1 + Math.floor(rand() * (c.people.length - 1))) % c.people.length }
    }
  }
  for (const s of c.scenes) {
    let at = start + ((s.week - 1) * 7 + s.day) * 864e5 + s.hour * 36e5 + 7 * 6e4
    // Clear the surrounding hour so filler can't wander into the scene.
    for (let i = out.length - 1; i >= 0; i--) if (Math.abs(out[i].at - at) < 90 * 6e4) out.splice(i, 1)
    for (const [who, text] of s.lines) { out.push({ at, who, text }); at += 6e4 }
  }
  out.sort((a, b) => a.at - b.at)
  const p = (n: number) => String(n).padStart(2, "0")
  return out.map(m => { const d = new Date(m.at); return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} - ${c.people[m.who]}: ${m.text}` }).join("\n")
}

/** The planted marks as text snippets, which is the format real labels use too. */
export function labels(c: EvalChat) {
  const lines = c.scenes.flatMap(s => s.lines)
  return {
    share: lines.filter(l => l[2] === "share").map(l => l[1]),
    avoid: lines.filter(l => l[2] === "avoid").map(l => l[1]),
    wrongContext: lines.filter(l => l[2] === "wrong context").map(l => l[1]),
    tooPrivate: lines.filter(l => l[2] === "too private").map(l => l[1]),
    missedBetter: lines.filter(l => l[2] === "missed a better moment").map(l => l[1]),
    running: c.running,
  }
}
