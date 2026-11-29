import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fieldMessage } from '../lib/pickers.js'

// Own tooltips: any element with data-tip. Used where an icon stands without its words.
function Tips() {
  const [tip, setTip] = useState(null)
  useEffect(() => {
    const show = (e) => {
      const el = e.target.closest?.('[data-tip]')
      if (!el) return setTip(null)
      const box = el.getBoundingClientRect()
      setTip({ text: el.dataset.tip, left: box.right + 10, top: box.top + box.height / 2 })
    }
    const hide = () => setTip(null)
    const events = [['pointerover', show], ['focusin', show], ['pointerdown', hide], ['click', hide], ['focusout', hide], ['keydown', hide], ['scroll', hide]]
    events.forEach(([name, handler]) => document.addEventListener(name, handler, true))
    return () => events.forEach(([name, handler]) => document.removeEventListener(name, handler, true))
  }, [])
  // The words repeat the control's own label, so screen readers skip them.
  return tip && (
    <div className="fixed z-30 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-white/15 text-white text-xs font-medium shadow-lg whitespace-nowrap pointer-events-none"
      aria-hidden="true" style={{ left: tip.left, top: tip.top }}>{tip.text}</div>
  )
}

// Own form messages, in place of the browser's bubbles.
function FormMessages() {
  const [problem, setProblem] = useState(null)
  useEffect(() => {
    let first = true
    let field = null
    const clear = () => {
      field?.removeAttribute('aria-invalid')
      field = null
      setProblem(null)
    }
    const invalid = (e) => {
      e.preventDefault()
      if (!first) return // only the first problem of one attempt is shown
      first = false
      setTimeout(() => { first = true })
      clear()
      field = e.target
      field.setAttribute('aria-invalid', 'true')
      field.focus()
      field.scrollIntoView({ block: 'nearest' })
      const box = field.getBoundingClientRect()
      // Inside a dialog the message must be part of that dialog, or the dialog would cover it.
      setProblem({ text: fieldMessage(field.validity, field), left: box.left, top: box.bottom + 6, home: field.closest('dialog') ?? document.body })
    }
    const events = [['invalid', invalid], ['input', clear], ['pointerdown', clear], ['scroll', clear]]
    events.forEach(([name, handler]) => document.addEventListener(name, handler, true))
    window.addEventListener('resize', clear)
    return () => {
      events.forEach(([name, handler]) => document.removeEventListener(name, handler, true))
      window.removeEventListener('resize', clear)
    }
  }, [])
  return problem && createPortal(
    <div className="fixed z-30 max-w-[min(320px,calc(100vw-24px))] px-3.5 py-2 border border-danger/30 border-l-4 border-l-danger rounded-xl bg-panel text-ink text-[13px] font-semibold shadow-lg"
      role="alert" style={{ left: problem.left, top: problem.top }}>{problem.text}</div>,
    problem.home,
  )
}

export default function Overlays() {
  return <><Tips /><FormMessages /></>
}
