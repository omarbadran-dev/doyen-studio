// A row of choices, one of them picked, with a pill that slides to it.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

export function Segmented<T extends string>(props: {
  label: string
  value: T
  options: { value: T; label: string; lang?: string }[]
  onChange: (value: T) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState({ left: 0, width: 0 })

  // Measured after every render, because a change of language moves the buttons.
  useLayoutEffect(() => {
    const picked = row.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
    if (!picked) return
    const { offsetLeft: left, offsetWidth: width } = picked
    setPill((now) => (now.left === left && now.width === width ? now : { left, width }))
  })

  // A radio group is one stop for Tab; the arrows move the choice, as screen readers expect.
  function arrow(e: KeyboardEvent<HTMLDivElement>) {
    const rtl = row.current ? getComputedStyle(row.current).direction === 'rtl' : false
    const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const at = props.options.findIndex((o) => o.value === props.value)
    const next = props.options[(at + step + props.options.length) % props.options.length]
    props.onChange(next.value)
    requestAnimationFrame(() => row.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus())
  }

  return (
    <div className="segmented" role="radiogroup" onKeyDown={arrow} aria-label={props.label} ref={row}>
      <span className="segmented-pill" style={{ left: pill.left, width: pill.width }} />
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === props.value}
          tabIndex={option.value === props.value ? 0 : -1}
          lang={option.lang}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
