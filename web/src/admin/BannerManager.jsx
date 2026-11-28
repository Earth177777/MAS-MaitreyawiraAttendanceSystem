import { useState } from 'react'
import { api } from '../lib/api.js'
import Icon from '../ui/Icon.jsx'
import { LoadState, useLoad } from './shared.jsx'

export default function BannerManager({ group, onSignedOut }) {
  const load = useLoad(`/admin/banners?group=${group.id}`, onSignedOut)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = load.data?.rows ?? []
  const max = load.data?.max ?? 10

  const upload = async (e) => {
    const files = [...e.target.files]
    e.target.value = ''
    if (files.length === 0) return
    setBusy(true)
    const problems = []
    let saved = 0
    // One at a time, so the upload order is the order they are shown in.
    for (const [i, file] of files.entries()) {
      setMessage(`Uploading ${i + 1} of ${files.length}…`)
      try {
        await api(`/admin/banners?group=${group.id}`, { method: 'POST', file })
        saved++
      } catch (problem) {
        if (problem.status === 401) return onSignedOut()
        problems.push(`${file.name}: ${problem.message}`)
      }
    }
    setMessage([`${saved} of ${files.length} added.`, ...problems].join(' '))
    setBusy(false)
    load.reload()
  }

  const remove = async (id, position) => {
    if (!window.confirm(`Remove banner ${position}? Check-in screens stop showing it.`)) return
    try {
      await api(`/admin/banners/${id}`, { method: 'DELETE' })
      setMessage('Banner removed.')
    } catch (problem) {
      if (problem.status === 401) return onSignedOut()
      setMessage(`Not removed. ${problem.message}`)
    }
    load.reload()
  }

  return (
    <section className="block" aria-labelledby="banners-title">
      <div className="block-head">
        <div>
          <h2 id="banners-title">Idle banners</h2>
          <small>Idle screens show them on the left side, in this order, 8 seconds each. PNG, JPEG or WebP, up to 5 MB each.</small>
        </div>
        <label className={`button primary${busy || rows.length >= max ? ' off' : ''}`}>
          <Icon name="upload" />Add images
          <input className="hidden" type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy || rows.length >= max} onChange={upload} />
        </label>
      </div>
      <LoadState load={load} />
      {load.data && rows.length === 0 && <p className="empty">No banners yet. Idle screens keep showing the clock.</p>}
      {rows.length > 0 && (
        <ol className="thumbs">
          {rows.map((row, i) => (
            <li key={row.id}>
              <img src={`/api/admin/banners/${row.id}`} alt={`Banner ${i + 1}`} />
              <div className="row between">
                <span>{i + 1} of {rows.length}</span>
                <button type="button" className="button small" aria-label={`Remove banner ${i + 1}`} onClick={() => remove(row.id, i + 1)}>Remove</button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p role="status">{message}</p>
    </section>
  )
}
