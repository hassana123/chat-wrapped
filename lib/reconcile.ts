import { cleanMessages, senders, type MessageOrigin, type Msg, type Raw } from "./whatsapp.ts"

export type MergedMessage = Msg & { origins: MessageOrigin[] }
type Entry = MergedMessage & { normalized: string }
export type Resolution = "both" | "first" | "second"
export type MergeConflict = { id: string; reason: "time" | "text"; first: MergedMessage; second: MergedMessage }
export type MergeSummary = { first: number; second: number; duplicates: number; recovered: number; onlyFirst: number; firstGapDays: number; secondGapDays: number; conflicts: number; total: number }
const MINUTE = 60_000
const senderKey = (name: string) => /^\+?[\d\s().-]+$/.test(name)
  ? name.replace(/\D/g, "")
  : name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase()

function entries(raws: Raw[], names: string[], side: MessageOrigin["side"]): Entry[] {
  return cleanMessages(raws, names, (record, at) => ({ side, record, at }))
    .map(message => ({ ...message, normalized: message.text.normalize("NFC").replace(/\s+/gu, " "),
      ...(message.ids ? { ids: message.ids.map(id => `${side}:${id}`) } : {}),
      ...(message.repliesTo ? { repliesTo: message.repliesTo.map(id => `${side}:${id}`) } : {}),
    }))
    .sort((a, b) => a.at - b.at)
}

function uniqueText(rows: Entry[]) {
  const index = new Map<string, Entry | null>()
  for (const row of rows) {
    if (row.normalized.length < 8) continue
    const key = row.who + ":" + row.normalized
    index.set(key, index.has(key) ? null : row)
  }
  return index
}

export function compareExports(first: Raw[], second: Raw[]) {
  const names = senders(first).map(p => p.name)
  const aliases = senders(second).map(p => p.name)
  if (names.length !== 2 || aliases.length !== 2) throw new Error("Two-export merge needs a chat with two senders in each file.")
  const a = entries(first, names, "first")
  const anchors = uniqueText(a)
  const options = [aliases, [...aliases].reverse()].map(mapping => {
    const b = entries(second, mapping, "second")
    const offsets = new Map<number, number>()
    for (const [key, other] of uniqueText(b)) {
      const original = anchors.get(key)
      if (!original || !other) continue
      const diff = original.at - other.at
      const offset = Math.round(diff / (15 * MINUTE)) * 15 * MINUTE
      if (Math.abs(offset) > 26 * 60 * MINUTE || Math.abs(diff - offset) >= MINUTE) continue
      offsets.set(offset, (offsets.get(offset) ?? 0) + 1)
    }
    const ranked = [...offsets].sort((x, y) => y[1] - x[1])
    const [offset = 0, matches = 0] = ranked[0] ?? []
    const sameSenders = mapping.every((name, i) => senderKey(name) === senderKey(names[i]))
    return { mapping, b, offset, matches, sameSenders, ambiguousOffset: ranked[1]?.[1] >= matches }
  })
  return { names, a, options }
}

function publicMessage(row: Entry): MergedMessage {
  const { normalized: _, ...message } = row
  return message
}

export function reconcileExports(comparison: ReturnType<typeof compareExports>, mapping: number, offset: number, confirmedSameChat = false) {
  const { a, options } = comparison
  const option = options[mapping]
  const manuallyConfirmed = option?.sameSenders && confirmedSameChat
  if (!option || (option.matches < 2 && !manuallyConfirmed)) {
    throw new Error("These exports don’t have enough matching messages to verify they’re the same chat. Check the conversation and date format in both files.")
  }
  // Do not apply an inferred clock shift without evidence for this mapping.
  if (offset !== 0 && (option.matches < 2 || option.ambiguousOffset || offset !== option.offset)) {
    throw new Error("The time difference between exports is unclear. Review the dates and sender mapping.")
  }
  const b = option.b.map(row => ({ ...row, at: row.at + offset }))
  const atMinute = (row: Entry) => row.who + ":" + Math.floor(row.at / MINUTE)
  const exact = (row: Entry) => row.who + ":" + row.at + ":" + row.normalized
  const minute = (row: Entry) => atMinute(row) + ":" + row.normalized
  // Match exact times first, then allow minute precision when one export omitted seconds.
  const buckets = (key: (row: Entry) => string, rows: Entry[]) => {
    const map = new Map<string, { rows: Entry[]; next: number }>()
    for (const row of rows) {
      const k = key(row)
      const bucket = map.get(k) ?? { rows: [], next: 0 }
      bucket.rows.push(row)
      map.set(k, bucket)
    }
    return map
  }
  const used = new Set<Entry>()
  const matched: MergedMessage[] = []
  const match = (row: Entry, bucket?: { rows: Entry[]; next: number }) => {
    const other = bucket && bucket.rows[bucket.next++]
    if (!other) return false
    used.add(other)
    const precise = row.at % MINUTE === 0 && other.at % MINUTE !== 0 ? other : row
    matched.push({ ...publicMessage(precise), origins: [...row.origins, ...other.origins], cut: row.cut || other.cut,
      ids: [...(row.ids ?? []), ...(other.ids ?? [])], repliesTo: [...(row.repliesTo ?? []), ...(other.repliesTo ?? [])],
    })
    return true
  }
  const exactBuckets = buckets(exact, b)
  const unmatched = a.filter(row => !match(row, exactBuckets.get(exact(row))))
  const minuteBuckets = buckets(minute, b.filter(row => !used.has(row) && row.at % MINUTE === 0))
  const secondBuckets = buckets(minute, b.filter(row => !used.has(row) && row.at % MINUTE !== 0))
  const onlyA = unmatched.filter(row => !match(row, (row.at % MINUTE === 0 ? secondBuckets : minuteBuckets).get(minute(row))))
  const onlyB = b.filter(row => !used.has(row))
  const conflicts: MergeConflict[] = []
  const pairedA = new Set<Entry>(), pairedB = new Set<Entry>()
  const pair = (first: Entry, second: Entry, reason: MergeConflict["reason"]) => {
    pairedA.add(first); pairedB.add(second)
    conflicts.push({ id: String(first.origins[0].record), reason, first: publicMessage(first), second: publicMessage(second) })
  }
  const byText = uniqueText(onlyB)
  const unpairedText = uniqueText(onlyA)
  for (const row of onlyA) {
    const identity = row.who + ":" + row.normalized
    const other = byText.get(identity)
    if (unpairedText.get(identity) === row && other && Math.abs(row.at - other.at) <= 24 * 60 * MINUTE) pair(row, other, "time")
  }
  // Same sender and minute can mean an edit or two separate messages. Ask instead of discarding either.
  const byMinute = new Map<string, Entry | null>()
  for (const row of onlyB) {
    if (pairedB.has(row)) continue
    const k = atMinute(row)
    byMinute.set(k, byMinute.has(k) ? null : row)
  }
  for (const row of onlyA) {
    if (pairedA.has(row)) continue
    const k = atMinute(row)
    const other = byMinute.get(k)
    if (other && row.normalized !== other.normalized) { pair(row, other, "text"); byMinute.delete(k) }
  }
  return { matched, onlyA: onlyA.filter(row => !pairedA.has(row)), onlyB: onlyB.filter(row => !pairedB.has(row)), conflicts, first: a.length, second: b.length,
    uncertainClock: option.matches < 2 || option.ambiguousOffset || option.offset !== offset,
  }
}

export function finishMerge(plan: ReturnType<typeof reconcileExports>, resolutions: Record<string, Resolution> = {}) {
  const rows = [...plan.matched, ...plan.onlyA.map(publicMessage), ...plan.onlyB.map(publicMessage)]
  let removed = 0
  for (const { id, first, second } of plan.conflicts) {
    const choice = resolutions[id]
    if (choice === "first" || choice === "second") {
      const selected = choice === "first" ? first : second
      rows.push({ ...selected, origins: [...first.origins, ...second.origins], cut: first.cut || second.cut })
      removed++
    } else rows.push({ ...first, cut: true }, { ...second, cut: true })
  }
  rows.sort((a, b) => a.at - b.at
    || Number(a.origins[0].side === "second") - Number(b.origins[0].side === "second")
    || a.origins[0].record - b.origins[0].record)
  const messages = rows.map((row, i) => {
    const date = new Date(row.at)
    const previous = rows[i - 1]
    const uncertainBoundary = plan.uncertainClock && previous && !previous.origins.some(a => row.origins.some(b => a.side === b.side))
    return { ...row, ...(uncertainBoundary ? { cut: true } : {}), day: date.toISOString().slice(0, 10), hour: date.getUTCHours() }
  })
  const firstDays = new Set<string>(), secondDays = new Set<string>()
  let onlyFirst = 0, recovered = 0
  for (const row of messages) {
    const first = row.origins.some(o => o.side === "first")
    const second = row.origins.some(o => o.side === "second")
    if (first) firstDays.add(row.day)
    if (second) secondDays.add(row.day)
    if (!second) onlyFirst++
    if (!first) recovered++
  }
  const firstGapDays = [...secondDays].filter(day => !firstDays.has(day)).length
  const secondGapDays = [...firstDays].filter(day => !secondDays.has(day)).length
  const summary: MergeSummary = { first: plan.first, second: plan.second, duplicates: plan.matched.length + removed, recovered, onlyFirst, firstGapDays, secondGapDays, conflicts: plan.conflicts.length, total: messages.length }
  return { messages, summary }
}
