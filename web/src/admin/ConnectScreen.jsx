import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { api } from '../lib/api.js'

function QrCode({ text }) {
  const src = useMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(text)
    code.make()
    return code.createDataURL(5, 16)
  }, [text])
  return <img className="qr" src={src} alt="QR code to scan with your password app" />
}

const KIND = { rotating: 'Rotating code', manual: 'Long manual key', '': 'No key yet' }

export default function ConnectScreen({ group, onChanged, onSignedOut }) {
  const [type, setType] = useState('rotating')
  const [made, setMade] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const create = async (e) => {
    e.preventDefault()
    if (type === 'manual' && !window.confirm('A manual key never changes and is 64 characters to enter. The rotating code is recommended. Create a manual key anyway?')) return
    if (group.keyType && !window.confirm('The old key stops connecting new computers. Computers already connected stay connected. Continue?')) return
    setBusy(true)
    setError('')
    try {
      setMade(await api(`/admin/groups/${group.id}/key`, { method: 'POST', body: { type } }))
      onChanged()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      else setError(problem.message)
    }
    setBusy(false)
  }

  return (
    <section className="block stack" aria-labelledby="connect-title">
      <div>
        <h2 id="connect-title">Screen key for {group.name}</h2>
        <small>One key connects every {group.name} computer, web or desktop. In use now: {KIND[group.keyType]}.</small>
      </div>
      {!made && (
        <form className="stack" onSubmit={create}>
          <fieldset className="choices">
            <legend>{group.keyType ? 'Replace it with' : 'Which kind of key?'}</legend>
            <label><input type="radio" name="type" checked={type === 'rotating'} onChange={() => setType('rotating')} />
              <span><strong>Rotating code (recommended)</strong><small>Your password app shows a new 6-digit code every 30 seconds. Short to type.</small></span></label>
            <label><input type="radio" name="type" checked={type === 'manual'} onChange={() => setType('manual')} />
              <span><strong>Long manual key</strong><small>64 characters that never change. Slow to enter. Use only if a password app is not possible.</small></span></label>
          </fieldset>
          <button className="button primary start" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create key'}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      {made?.type === 'rotating' && (
        <div className="rotating">
          <p>Add <strong>{group.name}</strong> to your password app now. <strong>This is shown only once.</strong></p>
          <div className="setup">
            <QrCode text={made.setupLink} />
            <ol>
              <li>In your password app, add a verification code and scan this QR code. If it cannot scan, enter the setup key:<code className="secret">{made.setupKey.match(/.{1,4}/g).join(' ')}</code></li>
              <li>On each {group.name} computer, enter the screen name <strong>{group.name}</strong> and the 6-digit code the app shows. Each code works once.</li>
            </ol>
          </div>
          <button type="button" className="button start" onClick={() => setMade(null)}>I have added it to my password app</button>
        </div>
      )}
      {made?.type === 'manual' && (
        <div className="rotating" role="status">
          <p>Manual key for <strong>{group.name}</strong>. <strong>It is shown only once.</strong> Spaces are ignored when typing it.</p>
          <code className="secret">{made.key.match(/.{4}/g).join(' ')}</code>
          <button type="button" className="button start" onClick={() => setMade(null)}>I have saved it</button>
        </div>
      )}
    </section>
  )
}
