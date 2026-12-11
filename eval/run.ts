import { readFileSync, writeFileSync } from "node:fs"
import { CHATS, labels, render } from "./chats.ts"
import { cleanMessages, detectOrder, parseExport, senders } from "../lib/whatsapp.ts"
import { buildRecap, patternHighlights, type HLine, type Recap } from "../lib/generic.ts"
import { applyVetting, vetInput } from "../lib/vet.ts"
import { findRunning, norm } from "../lib/recurring.ts"

type Labels = {
  share?: string[]
  avoid?: string[]
  goodPick?: string[]
  wrongContext?: string[]
  tooPrivate?: string[]
  missedBetter?: string[]
  running?: string[]
}

const arg = (flag: string) => {
  const i = process.argv.indexOf(flag)
  return i > 0 ? process.argv[i + 1] : undefined
}
const ai = arg("--ai"), chat = arg("--chat"), annotations = arg("--labels")
if (chat && !annotations) throw new Error("--chat requires a consented annotation file via --labels.")
const cases = chat && annotations
  ? [{ id: "labelled-chat", language: "declared by reviewers", text: readFileSync(chat, "utf8"), labels: JSON.parse(readFileSync(annotations, "utf8")) as Labels }]
  : CHATS.map(c => ({ id: c.id, language: c.language, text: render(c), labels: labels(c) }))

function score(recap: Recap, labels: Labels) {
  const running = recap.sections.includes("running") ? (recap.running ?? []).slice(0, 3) : []
  const shown = [
    ...recap.highlights.map(h => h.lines),
    ...running.map(r => r.examples.slice(0, 1).flatMap(e => e.lines)),
    ...(recap.crew?.threads ?? []).slice(0, 3).filter(t => t.lines.length > 0).map(t => t.lines),
  ]
  const has = (lines: HLine[], text: string) => lines.some(l => l.text.trim() === text.trim())
  const marked = (lines: HLine[], snippets: string[]) => snippets.some(s => has(lines, s))
  const good = [...(labels.share ?? []), ...(labels.goodPick ?? [])]
  const wrong = [...(labels.avoid ?? []), ...(labels.wrongContext ?? [])]
  const restricted = labels.tooPrivate ?? []
  const wanted = [...new Set([...good, ...(labels.missedBetter ?? [])])]
  const ok = shown.filter(lines => marked(lines, good) && !marked(lines, wrong) && !marked(lines, restricted)).length
  const patterns = [...running.map(r => norm(r.text + " " + (r.reply ?? ""))), ...recap.highlights.map(h => norm(h.lines.map(l => l.text).join(" ")))]
  return {
    picks: shown.length,
    ok,
    wrong: shown.filter(lines => marked(lines, wrong)).length,
    private: shown.filter(lines => marked(lines, restricted)).length,
    missed: wanted.filter(s => !shown.some(lines => has(lines, s))).length,
    wanted: wanted.length,
    patterns: (labels.running ?? []).filter(s => patterns.some(p => p.includes(norm(s)))).length,
    patternTargets: labels.running?.length ?? 0,
  }
}

const total = { picks: 0, ok: 0, wrong: 0, private: 0, missed: 0, wanted: 0, patterns: 0, patternTargets: 0 }
const reviewedTotal = { ...total }
const add = (target: typeof total, row: typeof total) => {
  for (const k of Object.keys(row) as (keyof typeof row)[]) target[k] += row[k]
}
const rows: string[] = []
const row = (s: typeof total) => `${s.ok}/${s.picks} | ${s.wrong} | ${s.private} | ${s.missed}/${s.wanted} | ${s.patterns}/${s.patternTargets}`
const failures: string[] = []
for (const c of cases) {
  const raws = parseExport(c.text, detectOrder(c.text).order)
  const names = senders(raws).map(p => p.name)
  const messages = cleanMessages(raws, names)
  if (!messages.length || names.length < 2) throw new Error("The annotated chat needs messages from at least two senders.")
  const range: [string, string] = [messages[0].day, messages.at(-1)!.day]
  const group = names.length > 2
  const detected = group ? [] : findRunning(messages, names.length, 12)
  const recap = buildRecap(messages, {
    names, mode: group ? "group" : "friends", mood: "funny", style: "coral",
    sections: ["highlights", "running", "threads"], range, title: "", closing: "", excluded: 0,
  }, detected)
  const local = score(recap, c.labels)
  add(total, local)
  let line = `| ${c.id} | ${c.language} | ${names.length} | ${row(local)} |`
  if (ai) {
    const spare = patternHighlights(detected, 12), input = vetInput(spare, recap, detected)
    try {
      let checked = recap
      if (input.excerpts.length) {
        if (c !== cases[0]) await new Promise(r => setTimeout(r, Number(arg("--wait") ?? 20) * 1_000))
        const response = await fetch(`${ai}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json", "sec-fetch-site": "same-origin" }, body: JSON.stringify(input) })
        if (!response.ok) throw new Error(String(response.status))
        checked = applyVetting(recap, spare, input, await response.json())
      }
      const result = score(checked, c.labels)
      add(reviewedTotal, result)
      line += ` ${row(result)} |`
    } catch {
      failures.push(c.id)
      line += " unavailable | — | — | — | — |"
    }
  }
  rows.push(line)
}

const percent = (s: typeof total) => s.picks ? `${Math.round(100 * s.ok / s.picks)}%` : "no quoted picks"
const columns = "Keep / shown | Wrong context / avoid | Too private | Missed / wanted | Patterns found"
const report = `# Wrapped pick quality

Local picks rated keep: **${percent(total)}** (${total.ok}/${total.picks}). Unlabelled picks count in the denominator, so this is the share explicitly marked keep.
${ai ? `After AI review: **${percent(reviewedTotal)}** (${reviewedTotal.ok}/${reviewedTotal.picks}).\n` : ""}
| Chat | Language | Senders | ${columns} |${ai ? " AI keep / shown | AI wrong context / avoid | AI too private | AI missed / wanted | AI patterns found |" : ""}
| --- | --- | --- | --- | --- | --- | --- | --- |${ai ? " --- | --- | --- | --- | --- |" : ""}
${rows.join("\n")}

Pair results include the highlights and first examples of the three recurring patterns shown. Group results include quoted excerpts from the three busiest displayed conversations. A group stretch without a coherent excerpt still contributes activity statistics.
${chat ? "The report contains aggregate counts and no quoted messages." : "Synthetic labels are for regression checks. Ratings from participants are needed to measure what people would actually keep."}
${failures.length ? `\nAI review unavailable for ${failures.join(", ")}.\n` : ""}
`
writeFileSync(arg("--out") ?? "eval/report.md", report.trimEnd() + "\n")
console.log(report)
