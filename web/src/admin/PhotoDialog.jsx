import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { preparePhoto } from '../lib/photo.js'
import Avatar from '../ui/Avatar.jsx'
import Icon from '../ui/Icon.jsx'
import { BTN, BTN_PRIMARY, ERROR, NOTE, SMALL } from '../ui/styles.js'
import { useConfirm } from '../ui/useConfirm.jsx'
import { Dialog } from './shared.jsx'

export const photoURL = (person) => (person.photo ? `/api/admin/staff/${person.id}/photo?v=${person.photo}` : '')

export default function PhotoDialog({ person, onClose, onSaved, onSignedOut }) {
  const [chosen, setChosen] = useState(null) // { blob, url }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, confirmWindow] = useConfirm()
  useEffect(() => () => { if (chosen) URL.revokeObjectURL(chosen.url) }, [chosen])

  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setError('')
    try {
      const blob = await preparePhoto(file)
      setChosen({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setError('That file could not be read as a picture. Choose a JPEG or PNG.')
    }
  }

  const send = async (what, request) => {
    setBusy(true)
    setError('')
    try {
      await request()
      onSaved()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`${what} ${problem.message}`)
      setBusy(false)
    }
  }
  const save = () => send('Not saved.', () => api(`/admin/staff/${person.id}/photo`, { method: 'PUT', file: chosen.blob }))
  const remove = async () => {
    if (!(await confirm({ title: 'Remove photo?', message: `The photo of ${person.name} will be deleted.`, action: 'Remove photo' }))) return
    send('Not removed.', () => api(`/admin/staff/${person.id}/photo`, { method: 'DELETE' }))
  }

  return (
    <Dialog title="Photo" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <small className={SMALL}>{person.name} · {person.code}</small>
        <Avatar src={chosen?.url ?? photoURL(person)} name={person.name} className="mx-auto w-44 h-44 rounded-2xl text-4xl" />
        <p className={NOTE}>Shown on check-in screens when this person checks in. Ask them before adding it. It is not used to recognise faces.</p>
        {!person.active && <p className={NOTE}>This person is turned off. Turn them on before adding a photo.</p>}
        {error && <p className={ERROR} role="alert">{error}</p>}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center flex-wrap gap-2.5">
            <label className={`${chosen ? BTN : BTN_PRIMARY} cursor-pointer ${busy || !person.active ? 'opacity-50 pointer-events-none' : ''}`}>
              <Icon name="upload" />{chosen ? 'Choose another' : person.photo ? 'Change photo' : 'Choose photo'}
              <input className="sr-only" type="file" accept="image/*" disabled={busy || !person.active} onChange={choose} />
            </label>
            {chosen && <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save photo'}</button>}
            {!chosen && person.photo && <button type="button" className={BTN} disabled={busy} onClick={remove}>Remove photo</button>}
          </div>
          <button type="button" className={BTN} onClick={onClose}>Close</button>
        </div>
      </div>
      {confirmWindow}
    </Dialog>
  )
}
