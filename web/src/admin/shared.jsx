import { useCallback, useEffect, useRef, useState } from 'react'
import { api, clockTime } from '../lib/api.js'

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
    <div className="heading">
      <div><h1>{title}</h1><p>{children}</p></div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  )
}

export function LoadState({ load }) {
  if (load.error) {
    return <p className="error" role="alert">{load.error} <button type="button" className="button small" onClick={load.reload}>Try again</button></p>
  }
  return load.loading && !load.data ? <p role="status">Loading…</p> : null
}

export const screenStatus = (screen) => (screen.lastSeen ? `Not updated since ${clockTime(screen.lastSeen)}` : 'Not connected yet')

export function Pager({ total, offset, limit, onChange }) {
  if (total <= limit) return <small>{total} shown</small>
  return (
    <div className="row">
      <button type="button" className="button small" disabled={offset === 0} onClick={() => onChange(offset - limit)}>Previous</button>
      <small>{offset + 1} to {Math.min(offset + limit, total)} of {total}</small>
      <button type="button" className="button small" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>Next</button>
    </div>
  )
}

export function Dialog({ title, onClose, children }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={title}>
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}
