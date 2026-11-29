import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import { ICON_BTN } from './styles.js'

// The app's own pick window, as in naspad-pos. A modal dialog sits above everything, also above
// another dialog, keeps the keyboard inside it, and Escape closes only this one.
export default function PickerDialog({ title, onClose, className = '', children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    if (!dialog.open) dialog.showModal()
    return () => {
      dialog.close()
      // Back to where the person was, unless that control has gone.
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  // showModal focuses the first button; pickers mark the choice that should have it instead.
  useEffect(() => {
    ref.current.querySelector('[data-start]')?.focus()
  }, [])

  // The window is drawn at the end of the page, but React still passes its events to the
  // component that opened it, so they are stopped here.
  const stop = (e) => e.stopPropagation()
  return createPortal(
    <dialog ref={ref}
      className={`w-[min(390px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] p-0 overflow-hidden border border-line rounded-2xl bg-panel text-ink shadow-[0_24px_60px_rgba(0,0,0,.24)] ${className}`}
      aria-label={title} onClose={stop} onSubmit={stop}
      onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose() }}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="flex flex-col gap-3 max-h-[min(560px,calc(100dvh-26px))] p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="m-0 text-base font-semibold">{title}</h2>
          <button type="button" className={`${ICON_BTN} !w-9 !min-h-[36px]`} aria-label="Close" onClick={onClose}><Icon name="close" size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
