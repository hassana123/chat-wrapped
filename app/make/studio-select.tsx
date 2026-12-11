"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { Check, ChevronDown } from "lucide-react"

type Option = { value: string; label: string }

export default function StudioSelect({ label, value, options, onChange, placeholder = "Select an option", disabled = false }: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const selected = options.findIndex(o => o.value === value)
  const expanded = open && !disabled && options.length > 0

  useEffect(() => {
    if (!expanded) return
    list.current?.focus()
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [expanded])

  useEffect(() => {
    if (expanded) list.current?.children[active]?.scrollIntoView({ block: "nearest" })
  }, [active, expanded])

  const show = (fallback = 0) => {
    setActive(selected < 0 ? fallback : selected)
    setOpen(true)
  }
  const choose = (index: number) => {
    const option = options[index]
    if (!option) return
    setOpen(false)
    trigger.current?.focus()
    onChange(option.value)
  }
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case "ArrowDown": setActive(i => Math.min(i + 1, options.length - 1)); break
      case "ArrowUp": setActive(i => Math.max(i - 1, 0)); break
      case "Home": setActive(0); break
      case "End": setActive(options.length - 1); break
      case "Enter":
      case " ": choose(active); break
      case "Escape": setOpen(false); trigger.current?.focus(); break
      case "Tab":
        trigger.current?.focus()
        setOpen(false)
        return
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey) return
        const char = event.key.toLocaleLowerCase()
        for (let step = 1; step <= options.length; step++) {
          const next = (active + step) % options.length
          if (options[next].label.toLocaleLowerCase().startsWith(char)) { setActive(next); break }
        }
        break
      }
    }
    event.preventDefault()
  }

  return (
    <div ref={root} className="min-w-0" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
    }}>
      <span id={id + "-label"} className="mb-1 block">{label}</span>
      <button ref={trigger} type="button" disabled={disabled || !options.length} aria-haspopup="listbox" aria-expanded={expanded}
        aria-controls={expanded ? id + "-list" : undefined} aria-labelledby={id + "-label " + id + "-value"}
        className="field flex items-center justify-between gap-2 text-left disabled:opacity-50"
        onClick={() => expanded ? setOpen(false) : show()}
        onKeyDown={e => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault(); show(e.key === "ArrowDown" ? 0 : options.length - 1)
          }
        }}>
        <span id={id + "-value"} className="break-words">{options[selected]?.label ?? placeholder}</span>
        <ChevronDown aria-hidden="true" size={16} className={expanded ? "shrink-0 rotate-180" : "shrink-0"} />
      </button>
      {expanded && (
        <div ref={list} id={id + "-list"} role="listbox" tabIndex={-1} aria-labelledby={id + "-label"}
          aria-activedescendant={id + "-option-" + active} onKeyDown={navigate}
          className="mt-1 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-cream/25 bg-plum p-1 text-cream shadow-xl">
          {options.map((o, i) => (
            <div key={o.value} id={id + "-option-" + i} role="option" aria-selected={selected === i}
              onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(i)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${active === i ? "bg-cream/20" : ""}`}>
              <span className="min-w-0 flex-1 break-words">{o.label}</span>
              {selected === i && <Check aria-hidden="true" size={16} className="shrink-0 text-gold" />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
