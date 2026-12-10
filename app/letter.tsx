"use client"
import { useEffect, useState } from "react"
import { Check, PenLine, RotateCcw } from "lucide-react"
import { LETTER } from "@/lib/story"
import { Frame, Kicker, Rise } from "./ui"

// The letter is Hassana's own words, so edits are kept on this device.
const KEY = "wrapped.letter.v1"
export const readLetter = () => (typeof localStorage !== "undefined" && localStorage.getItem(KEY)) || LETTER

export default function Letter() {
  const [text, setText] = useState(LETTER)
  const [editing, setEditing] = useState(false)
  useEffect(() => setText(readLetter()), [])
  const save = (value: string) => {
    setText(value)
    if (value === LETTER) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, value)
  }
  const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  return (
    <Frame theme="t-cream" align="top">
      <div className="flex items-center justify-between gap-3">
        <Kicker>A letter</Kicker>
        <div className="flex gap-1.5" data-nodrag>
          {editing && text !== LETTER && (
            <button type="button" onClick={() => save(LETTER)} className="soft inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"><RotateCcw size={13} /> Reset</button>
          )}
          <button type="button" onClick={() => setEditing(e => !e)} className="soft inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold">
            {editing ? <><Check size={13} /> Done</> : <><PenLine size={13} /> Edit</>}
          </button>
        </div>
      </div>
      {editing ? (
        <textarea data-nodrag value={text} onChange={e => save(e.target.value)} aria-label="Edit the letter"
          className="serif mt-5 min-h-[60dvh] w-full resize-none rounded-2xl bg-plum/5 p-4 text-[17px] leading-[1.6] text-plum outline-none ring-1 ring-plum/15" />
      ) : (
        <div className="serif mt-5 space-y-4 text-[clamp(1.05rem,4.4vw,1.2rem)] leading-[1.6]">
          {paragraphs.map((para, i) => (
            <Rise key={i + para.slice(0, 12)} delay={0.4 + i * 1.1} y={8}>
              <p className={`whitespace-pre-line ${i === 0 || i === paragraphs.length - 1 ? "font-semibold italic" : ""}`}>{para}</p>
            </Rise>
          ))}
        </div>
      )}
    </Frame>
  )
}
