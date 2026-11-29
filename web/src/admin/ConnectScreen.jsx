import ScrollList from '../ui/ScrollList.jsx'
import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { api, clockTime } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import { BLOCK, BTN, BTN_PRIMARY, BTN_SMALL, ERROR, FIELD, SECRET, SMALL } from '../ui/styles.js'
import { useConfirm } from '../ui/useConfirm.jsx'
import { LoadState, useLoad } from './shared.jsx'

function QrCode({ text }) {
  const src = useMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(text)
    code.make()
    return code.createDataURL(5, 16)
  }, [text])
  return <img className="w-[184px] h-[184px] p-2 rounded-xl border border-line bg-white [image-rendering:pixelated]" src={src} alt="QR code to scan with your password app" />
}

const whenText = (iso) => `${new Date(iso).toLocaleDateString('en-GB')} ${clockTime(iso)}`

export default function ConnectScreen({ group, onChanged, onSignedOut }) {
  const keysLoad = useLoad(`/admin/groups/${group.id}/keys`, onSignedOut)
  const [label, setLabel] = useState('')
  const [made, setMade] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [confirm, confirmWindow] = useConfirm()

  const create = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const reply = await api(`/admin/groups/${group.id}/key`, { method: 'POST', body: { label: label.trim() } })
      setMade(reply)
      setLabel('')
      keysLoad.reload()
      onChanged()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      else setError(problem.message)
    }
    setBusy(false)
  }

  const revoke = async (key) => {
    const name = key.label || `Key #${key.id}`
    if (!(await confirm({
      title: `Revoke ${name}?`,
      message: 'This key will stop connecting new computers. Other keys and already-connected computers stay working.',
      action: 'Revoke key',
    }))) return
    setError('')
    try {
      await api(`/admin/groups/${group.id}/keys/${key.id}/revoke`, { method: 'POST' })
      keysLoad.reload()
      onChanged()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      else setError(problem.message)
    }
  }

  const keys = keysLoad.data?.rows ?? []
  const activeCount = keys.filter((k) => !k.revoked).length

  return (
    <section className={`${BLOCK} flex flex-col gap-4`} aria-labelledby="connect-title">
      <div>
        <h2 id="connect-title" className="text-base font-semibold text-ink">Screen keys for {group.name}</h2>
        <small className={SMALL}>
          {activeCount > 0 ? `${activeCount} active key(s). ` : 'No active key yet. '}
          Add a separate key per admin or device—existing keys keep working until revoked.
        </small>
      </div>

      {!made && (
        <form className="flex flex-wrap items-center gap-2.5" onSubmit={create}>
          <input
            className={`${FIELD} flex-1 min-w-[200px]`}
            maxLength={80}
            aria-label="Key label"
            placeholder="Label (optional), e.g. Alice's phone"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <button className={BTN_PRIMARY} type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Add key'}
          </button>
        </form>
      )}
      {error && <p className={ERROR} role="alert">{error}</p>}

      {made && (
        <div className="flex flex-col gap-4 p-5 border border-primary/40 bg-primary-soft/30 rounded-xl">
          <p className="text-sm">
            Add <strong>{made.label ? `${group.name} (${made.label})` : group.name}</strong> to your password app now. <strong>This is shown only once.</strong>
          </p>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] max-[640px]:grid-cols-1 gap-5 items-start">
            <QrCode text={made.setupLink} />
            <ol className="grid gap-3 pl-5 list-decimal text-sm">
              <li>In your password app, add a verification code and scan this QR code. If it cannot scan, enter the setup key:<code className={`${SECRET} mt-2`}>{made.setupKey.match(/.{1,4}/g).join(' ')}</code></li>
              <li>On each {group.name} computer, enter the screen name <strong>{group.name}</strong> and the 6-digit code the app shows. Each code works once.</li>
            </ol>
          </div>
          <button type="button" className={`${BTN} self-start`} onClick={() => setMade(null)}>I have added it to my password app</button>
        </div>
      )}

      <div className="pt-2 border-t border-line flex flex-col gap-2">
        <LoadState load={keysLoad} />
        {keys.length > 0 && (
          <ScrollList rows={3} label="Screen keys" loaded={keys.length}>
          <ul className="divide-y divide-line">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink truncate">{k.label || `Key #${k.id}`}</div>
                  <div className="text-xs text-muted">
                    Created {whenText(k.createdAt)} · {k.lastUsedAt ? `Last used ${whenText(k.lastUsedAt)}` : 'Never used'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone={k.revoked ? '' : 'success'}>{k.revoked ? 'Revoked' : 'Active'}</Badge>
                  {!k.revoked && (
                    <button type="button" className={BTN_SMALL} onClick={() => revoke(k)}>Revoke</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          </ScrollList>
        )}
      </div>
      {confirmWindow}
    </section>
  )
}
