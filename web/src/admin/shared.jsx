import { useCallback, useEffect, useRef, useState } from 'react'
import { api, clockTime } from '../lib/api.js'
import Icon from '../ui/Icon.jsx'
import { BTN_SMALL, DIALOG, ERROR, ICON_BTN, SMALL } from '../ui/styles.js'

// Loads one admin address, and sends the user to sign-in when the session has ended.
export function useLoad(path, onSignedOut) {
  const [state, setState] = useState({ data: null, error: '', status: 0, loading: true })
  const latest = useRef(0)
  const reload = useCallback(async () => {
    const turn = ++latest.current
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await api(path)
      // A slow older answer must not replace a newer one.
      if (turn === latest.current) setState({ data, error: '', status: 200, loading: false })
    } catch (error) {
      if (error.status === 401) onSignedOut()
      else if (turn === latest.current) setState({ data: null, error: error.message, status: error.status, loading: false })
    }
  }, [path, onSignedOut])
  useEffect(() => {
    reload()
  }, [reload])
  return { ...state, reload }
}

export function Heading({ title, children, actions }) {
  return (
    <div className="flex justify-between items-end flex-wrap gap-4">
      <div>
        <h1 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink">{title}</h1>
        <p className="mt-1 text-sm text-muted">{children}</p>
      </div>
      {actions && <div className="flex items-center flex-wrap gap-2.5">{actions}</div>}
    </div>
  )
}

export function LoadState({ load }) {
  if (load.error) {
    return (
      <p className={ERROR} role="alert">
        {load.error} <button type="button" className={BTN_SMALL} onClick={load.reload}>Try again</button>
      </p>
    )
  }
  return load.loading && !load.data ? <p className={SMALL} role="status">Loading…</p> : null
}

export const screenStatus = (screen) => (screen.lastSeen ? `Not updated since ${clockTime(screen.lastSeen)}` : 'Not connected yet')

export function Dialog({ title, onClose, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return (
    <dialog ref={dialog} className={DIALOG} onClose={(e) => e.target === e.currentTarget && onClose()} aria-label={title}>
      <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-line bg-panel">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <button type="button" className={`${ICON_BTN} !w-8 !min-h-[32px] !border-transparent !shadow-none`} aria-label="Close" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="p-6 overflow-y-auto max-h-[calc(100dvh-110px)]">
        {children}
      </div>
    </dialog>
  )
}
