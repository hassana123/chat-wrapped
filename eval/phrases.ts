// What the phrase lists can't recognise in a chat. Run it on a new chat, or whenever the
// language mix changes, and add what it finds to lib/laugh.ts or SWEET in lib/generic.ts.
//   npm run phrases -- --chat path/to/_chat.txt
import { readFileSync } from "node:fs"
import { detectOrder, isText, parseExport } from "../lib/whatsapp.ts"
import { phraseCoverage } from "../lib/coverage.ts"

const i = process.argv.indexOf("--chat")
if (i < 0 || !process.argv[i + 1]) throw new Error("Usage: npm run phrases -- --chat path/to/_chat.txt")
const raw = readFileSync(process.argv[i + 1], "utf8")
const c = phraseCoverage(parseExport(raw, detectOrder(raw).order).filter(isText).map(r => r.body), 40)
const pct = (x: number) => `${(x * 100).toFixed(1)}%`
console.log(`${c.texts} texts · laugh/sweet recognised in ${pct(c.recognised)} · English function words ${pct(c.english)} · other scripts ${pct(c.otherScript)}`)
console.log(c.warning || "No language warning.")
console.log("\nShort texts sent again and again that no list recognises (candidates to add):")
for (const u of c.unknown) console.log(`  ${String(u.n).padStart(5)}  ${u.text}`)
