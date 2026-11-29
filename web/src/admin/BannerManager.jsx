import { useState } from 'react'
import { api } from '../lib/api.js'
import Icon from '../ui/Icon.jsx'
import { BLOCK, BTN_PRIMARY, BTN_SMALL, EMPTY, SMALL } from '../ui/styles.js'
import { useConfirm } from '../ui/useConfirm.jsx'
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

  const [confirm, confirmWindow] = useConfirm()
  const remove = async (id, position) => {
    if (!(await confirm({ title: `Remove banner ${position}?`, message: 'Check-in screens stop showing it.', action: 'Remove banner' }))) return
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
    <section className={BLOCK} aria-labelledby="banners-title">
      <div className="flex justify-between items-start flex-wrap gap-3 mb-5">
        <div>
          <h2 id="banners-title" className="text-base font-semibold text-ink">Idle banners</h2>
          <small className={`${SMALL} block max-w-[52ch]`}>Idle screens show them on the left side, in this order, 8 seconds each. PNG, JPEG or WebP, up to 5 MB each.</small>
        </div>
        <label className={`${BTN_PRIMARY}${busy || rows.length >= max ? ' opacity-50 pointer-events-none' : ''}`}>
          <Icon name="upload" size={18} />Add images
          <input className="sr-only" type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy || rows.length >= max} onChange={upload} />
        </label>
      </div>
      <LoadState load={load} />
      {load.data && rows.length === 0 && <p className={EMPTY}>No banners of your own yet. Idle screens show the built-in ones: the point system (mps.maitreyawira.com), MITC and a test banner. Your uploads replace all three.</p>}
      {rows.length > 0 && (
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {rows.map((row, i) => (
            <li key={row.id} className="p-2.5 rounded-xl border border-line bg-subtle/40">
              <img className="block w-full aspect-video mb-2.5 object-contain rounded-lg bg-[#0e1011]" src={`/api/admin/banners/${row.id}`} alt={`Banner ${i + 1}`} />
              <div className="flex items-center justify-between gap-3">
                <span className={SMALL}>{i + 1} of {rows.length}</span>
                <button type="button" className={BTN_SMALL} aria-label={`Remove banner ${i + 1}`} onClick={() => remove(row.id, i + 1)}>Remove</button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {message && <p className={`${SMALL} mt-3`} role="status">{message}</p>}
      {confirmWindow}
    </section>
  )
}
