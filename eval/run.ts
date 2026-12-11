// Scores the generator's picks against marked moments.
//   npm run eval                          the synthetic chats, rules only
//   npm run eval -- --ai http://127.0.0.1:3000   also run the AI review through a local server
//   npm run eval -- --chat path/to/chat.txt --labels path/to/labels.json   a real, consented chat
// Writes eval/report.md. Chat text never leaves this machine, except the
// excerpts sent to the AI review when --ai is given (as in the app).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { CHATS, labels, render } from "./chats.ts"
import { cleanMessages, detectOrder, parseExport, senders } from "../lib/whatsapp.ts"
import { buildRecap, findHighlights, type Highlight, type Recap } from "../lib/generic.ts"
import { applyVetting, vetInput } from "../lib/vet.ts"
import { norm } from "../lib/recurring.ts"

type Labels = { share: string[]; avoid: string[]; running: string[] }
type Case = { id: string; language: string; style: string; text: string; labels: Labels }

const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
const ai = arg("--ai")
const cases: Case[] = arg("--chat")
  ? [{ id: arg("--chat")!.split(/[\\/]/).pop()!, language: "?", style: "?", text: readFileSync(arg("--chat")!, "utf8"), labels: JSON.parse(readFileSync(arg("--labels")!, "utf8")) }]
  : CHATS.map(c => ({ id: c.id, language: c.language, style: c.style, text: render(c), labels: labels(c) }))

// A marked line counts when it's in the excerpt word for word (emoji-only laughs repeat, so no partial matches).
const has = (h: Highlight, snippet: string) => h.lines.some(l => l.text.trim() === snippet.trim())
/** shown: how many running jokes count (8 candidates go to the AI; 3 are shown in the Wrapped). */
function score(hl: Highlight[], running: Recap["running"], l0: Labels, shown = 3, group = false) {
  // Group Wrappeds tell their story with group stats: no picked highlights or running jokes to score.
  const l = group ? { share: [], avoid: [], running: [] } : l0
  const share = hl.filter(h => l.share.some(s => has(h, s))).length
  const avoid = hl.filter(h => l.avoid.some(s => has(h, s))).length
  const covered = l.share.filter(s => hl.some(h => has(h, s))).length
  const runs = (running ?? []).slice(0, shown).map(r => norm(r.text + " " + (r.reply ?? "")))
  const found = l.running.filter(x => runs.some(r => r.includes(norm(x)))).length
  return { picks: hl.length, share, avoid, other: hl.length - share - avoid, recall: l.share.length ? covered / l.share.length : 1, covered, wanted: l.share.length, found, runningWanted: l.running.length, missed: l.share.filter(s => !hl.some(h => has(h, s))) }
}

async function review(recap: Recap, spare: Highlight[]): Promise<Recap | string> {
  const input = vetInput(spare, recap)
  try {
    const res = await fetch(`${ai}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json", "sec-fetch-site": "same-origin" }, body: JSON.stringify(input) })
    const answer = await res.json()
    if (!res.ok) return String(answer?.error ?? res.status)
    return applyVetting(recap, spare, input, answer)
  } catch (e) { return e instanceof Error ? e.message : "failed" }
}

const rows: string[] = []
const totals = { rules: { share: 0, avoid: 0, picks: 0, covered: 0, wanted: 0, found: 0, runs: 0 }, ai: { share: 0, avoid: 0, picks: 0, covered: 0, wanted: 0, found: 0, runs: 0 } }
const add = (t: typeof totals.rules, s: ReturnType<typeof score>) => { t.share += s.share; t.avoid += s.avoid; t.picks += s.picks; t.covered += s.covered; t.wanted += s.wanted; t.found += s.found; t.runs += s.runningWanted }
const notes: string[] = []

for (const c of cases) {
  const raws = parseExport(c.text, detectOrder(c.text).order)
  const people = senders(raws).map(p => p.name)
  const ms = cleanMessages(raws, people)
  const names = people.map(p => p.split(" ")[0])
  const range: [string, string] = [ms[0].day, ms[ms.length - 1].day]
  const recap = buildRecap(ms, { names, mode: people.length > 2 ? "group" : "friends", mood: "funny", moods: ["funny"], style: "coral", sections: ["numbers", "talk", "highlights", "running", "amebo", "awards"], range, title: "", closing: "", excluded: 0 } as never)
  const group = people.length > 2
  const rules = score(recap.highlights, recap.running, c.labels, 8, group)
  add(totals.rules, rules)
  let line = `| ${c.id} | ${c.language} | ${people.length} | ${group ? "off for groups | – | –" : `${rules.share}/${rules.picks} | ${rules.avoid} | ${rules.covered}/${rules.wanted}`} | ${group ? "off for groups" : `${rules.found}/${rules.runningWanted}`} |`
  if (ai) {
    // Free AI plans limit tokens per minute: space the reviews out.
    if (c !== cases[0]) await new Promise(r => setTimeout(r, Number(arg("--wait") ?? 20) * 1000))
    const vetted = await review(recap, findHighlights(ms, names, 3))
    if (typeof vetted === "string") { line += ` AI failed: ${vetted} | | | |`; notes.push(`${c.id}: AI review failed (${vetted})`) }
    else {
      const s = score(vetted.highlights, vetted.running, c.labels, 3, group)
      add(totals.ai, s)
      line += group ? " off for groups | – | – | off for groups |" : ` ${s.share}/${s.picks} | ${s.avoid} | ${s.covered}/${s.wanted} | ${s.found}/${s.runningWanted} |`
      if (s.missed.length) notes.push(`${c.id} (with AI) missed: ${s.missed.map(m => `“${m.slice(0, 60)}”`).join("; ")}`)
    }
  }
  for (const h of recap.highlights.filter(h => c.labels.avoid.some(a => has(h, a)))) notes.push(`${c.id} (rules) bad pick, ${h.kind}: ${h.lines.map(l => `${names[l.who]}: ${l.text.slice(0, 50)}`).join(" / ")}`)
  if (rules.missed.length) notes.push(`${c.id} (rules) missed: ${rules.missed.map(m => `“${m.slice(0, 60)}”`).join("; ")}`)
  const top = (recap.running ?? []).slice(0, 8).map(r => `“${r.text}${r.reply ? ` → ${r.reply}` : ""}”`).join(", ")
  notes.push(`${c.id} running jokes found (rules): ${top || "none"}`)
  rows.push(line)
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–")
const head = `| chat | language | people | rules: good picks | rules: bad picks | rules: marked moments found | rules: running jokes (in 8 candidates) |${ai ? " AI: good picks | AI: bad picks | AI: marked found | AI: running jokes (in 3 shown) |" : ""}\n|---|---|---|---|---|---|---|${ai ? "---|---|---|---|" : ""}`
const sum = (k: "rules" | "ai") => { const t = totals[k]; return `${k === "rules" ? "Rules" : "With AI review"}: ${pct(t.share, t.picks)} of picks were marked moments, ${t.avoid} bad picks, ${pct(t.covered, t.wanted)} of marked moments found, ${t.found}/${t.runs} running jokes ${k === "rules" ? "among the 8 candidates" : "in the 3 shown"}.` }
const report = `# Pick quality on ${arg("--chat") ? "a labelled chat" : "the synthetic chats"}

Run on ${new Date().toISOString().slice(0, 10)}. “Good picks” are highlights that contain a moment marked *share*; “bad picks” contain one marked *avoid* (a laugh at a hidden photo, a real argument, a code). Picks that are neither are ordinary exchanges. The marks are one author's judgment on made-up chats, not people's: treat this as a regression check, and label consented chats for real answers.

${sum("rules")}
${ai ? sum("ai") : ""}

${head}
${rows.join("\n")}

## Notes
${notes.map(n => `- ${n}`).join("\n")}
`
mkdirSync("eval", { recursive: true })
writeFileSync("eval/report.md", report)
console.log(report)
