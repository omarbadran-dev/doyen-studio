// A button for something that can't be taken back (#260): the first press asks "Sure?",
// the second does it. It settles back by itself after a few seconds, or when focus leaves.
import { useEffect, useState, type ReactNode } from 'react'

export default function TwoStep(props: {
  className: string
  label: ReactNode
  sure: ReactNode
  /** False skips the question, for something with nothing to lose. */
  ask?: boolean
  onConfirm: () => void
}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(timer)
  }, [armed])
  return (
    <button
      className={`${props.className} ${armed ? 'danger' : ''}`}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (!armed && props.ask !== false) return setArmed(true)
        setArmed(false)
        props.onConfirm()
      }}
    >
      {armed ? props.sure : props.label}
    </button>
  )
}
