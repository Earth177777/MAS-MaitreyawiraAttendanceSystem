import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { analyzeFrame, ensureFaceEngine, extractEmbedding } from '../lib/faceEngine.js'
import { POSE_STEPS, checkPoseStep, serializeTemplate } from '../lib/faceMath.js'
import { faceStatus } from '../lib/faceStatus.js'
import { nextWanted } from '../lib/scrollList.js'
import Avatar from '../ui/Avatar.jsx'
import { Badge } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import ScrollList from '../ui/ScrollList.jsx'
import SearchField from '../ui/SearchField.jsx'
import { BTN, BTN_PRIMARY, BTN_SMALL, ERROR, FIELD, FIELD_LABEL, NOTE, PANEL, SMALL, STATUS_BTN, TABLE, TD, TH } from '../ui/styles.js'
import { useConfirm } from '../ui/useConfirm.jsx'
import PhotoDialog, { photoURL } from './PhotoDialog.jsx'
import { Dialog, Heading, LoadState, useLoad } from './shared.jsx'

const BATCH = 50 // rows asked for at a time while scrolling
const HOLD_MS = 350

function arcPath(cx, cy, r, startDeg, endDeg) {
  const rad = (d) => (d * Math.PI) / 180
  const x1 = cx + r * Math.cos(rad(startDeg))
  const y1 = cy + r * Math.sin(rad(startDeg))
  const x2 = cx + r * Math.cos(rad(endDeg))
  const y2 = cy + r * Math.sin(rad(endDeg))
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`
}

const ARCS = [
  ['up', -130, -50],
  ['right', -40, 40],
  ['down', 50, 130],
  ['left', 140, 220],
]

function PoseRing({ stepIndex, captured }) {
  const activeId = POSE_STEPS[stepIndex]?.id
  const centerDone = captured.includes('center')
  const centerActive = activeId === 'center'
  return (
    <svg viewBox="0 0 220 220" className="relative w-52 h-52 pointer-events-none" aria-hidden="true">
      <circle cx="110" cy="110" r="80" fill="none" strokeWidth="4"
        stroke={centerDone ? '#74e0a2' : centerActive ? '#6f90ff' : 'rgba(255,255,255,0.28)'}
        strokeDasharray={centerDone ? undefined : '6 6'} />
      {ARCS.map(([id, a, b]) => {
        const done = captured.includes(id)
        const active = activeId === id
        return (
          <path key={id} d={arcPath(110, 110, 94, a, b)} fill="none" strokeLinecap="round" strokeWidth="7"
            stroke={done ? '#74e0a2' : active ? '#6f90ff' : 'rgba(255,255,255,0.2)'} />
        )
      })}
    </svg>
  )
}

function PersonDialog({ group, person, onClose, onSaved, onSignedOut }) {
  const adding = !person.id
  const [fields, setFields] = useState({
    code: person.code ?? '', name: person.name ?? '', class: person.class ?? '', cardCode: person.cardCode ?? '', active: person.active ?? true,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setFields({ ...fields, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const [confirm, confirmWindow] = useConfirm()

  const submit = async (e) => {
    e.preventDefault()
    // Turning someone off deletes what shows or recognises them, so say which and ask.
    const lost = !adding && person.active && !fields.active ? [person.hasFace && 'face data', person.photo && 'photo'].filter(Boolean).join(' and ') : ''
    if (lost && !(await confirm({ title: `Turn off ${person.name}?`, message: `Their ${lost} will be deleted and cannot be brought back. Past attendance records stay.`, action: `Turn off and delete ${lost}` }))) return
    setBusy(true)
    setError('')
    try {
      if (adding) {
        await api('/admin/staff', {
          method: 'POST',
          body: { groupId: group.id, code: fields.code, name: fields.name, class: fields.class, cardCode: fields.cardCode },
        })
      } else {
        await api(`/admin/staff/${person.id}`, {
          method: 'PATCH',
          body: { name: fields.name, class: fields.class, cardCode: fields.cardCode, active: fields.active },
        })
      }
      onSaved()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`Not saved. ${problem.message}`)
      setBusy(false)
    }
  }

  // A card reader typing into the card box fills it in; its Enter must not save the form early.
  const holdEnter = (e) => e.key === 'Enter' && e.preventDefault()

  return (
    <Dialog title={adding ? 'Add person' : 'Edit person'} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <label className={FIELD_LABEL}>ID<input className={FIELD} required maxLength={64} disabled={!adding} value={fields.code} onChange={set('code')} /></label>
        <label className={FIELD_LABEL}>Name<input className={FIELD} required maxLength={120} value={fields.name} onChange={set('name')} /></label>
        <label className={FIELD_LABEL}>Class<input className={FIELD} maxLength={80} value={fields.class} onChange={set('class')} /></label>
        <label className={FIELD_LABEL}>Card code (tap the card or type it)<input className={FIELD} required maxLength={64} autoComplete="off" value={fields.cardCode} onChange={set('cardCode')} onKeyDown={holdEnter} /></label>
        {!adding && <p className={NOTE}>Face data: {faceStatus(person).label}</p>}
        {!adding && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={fields.active} onChange={set('active')} />Works here (untick to stop check-ins and delete face data and photo; past records stay)</label>}
        {error && <p className={ERROR} role="alert">{error}</p>}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button type="button" className={BTN} onClick={onClose}>Cancel</button>
          <button type="submit" className={BTN_PRIMARY} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
      {confirmWindow}
    </Dialog>
  )
}

function CardCodeDialog({ person, onClose, onSaved, onSignedOut }) {
  const [cardCode, setCardCode] = useState(person.cardCode ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`/admin/staff/${person.id}`, { method: 'PATCH', body: { cardCode } })
      onSaved()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`Not saved. ${problem.message}`)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Set card code" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <small className={SMALL}>{person.name} · {person.code}</small>
        <label className={FIELD_LABEL}>Card code (tap the card or type it)
          <input className={FIELD} required autoFocus maxLength={64} autoComplete="off" value={cardCode}
            onChange={(e) => setCardCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
        </label>
        {error && <p className={ERROR} role="alert">{error}</p>}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button type="button" className={BTN} onClick={onClose}>Cancel</button>
          <button type="submit" className={BTN_PRIMARY} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Dialog>
  )
}

function FaceDialog({ person, onClose, onSaved, onSignedOut }) {
  const video = useRef(null)
  const mounted = useRef(true)
  const onSavedRef = useRef(onSaved)
  const onSignedOutRef = useRef(onSignedOut)
  onSavedRef.current = onSaved
  onSignedOutRef.current = onSignedOut

  const [cameraReady, setCameraReady] = useState(false)
  const [cameraProblem, setCameraProblem] = useState('')
  const [consent, setConsent] = useState(false)
  const [phase, setPhase] = useState('idle') // idle | loading | scanning | saving
  const [stepIndex, setStepIndex] = useState(0)
  const [captured, setCaptured] = useState([])
  const [prompt, setPrompt] = useState('Position face inside the circle and start guided scan.')
  const [error, setError] = useState('')
  const [confirm, confirmWindow] = useConfirm()

  useEffect(() => () => { mounted.current = false }, [])

  useEffect(() => {
    let stream
    let stopped = false
    const start = async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('unavailable')
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
        if (stopped) stream.getTracks().forEach((t) => t.stop())
        else if (video.current) video.current.srcObject = stream
        setCameraProblem('')
      } catch (err) {
        setCameraReady(false)
        setCameraProblem(err.name === 'NotAllowedError' ? 'Camera permission is off.' : 'No camera is available.')
      }
    }
    start()
    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  // Pre-warm the local WASM models while the user positions their face and ticks consent.
  useEffect(() => {
    if (cameraReady) ensureFaceEngine().catch(() => {})
  }, [cameraReady])

  const saveVectors = async (vectors) => {
    setPhase('saving')
    setPrompt('Saving face template…')
    try {
      // The scan can only be started with the consent box ticked.
      await api(`/admin/staff/${person.id}/face`, { method: 'PUT', body: { ...serializeTemplate(vectors), consent: true } })
      if (mounted.current) onSavedRef.current()
    } catch (problem) {
      if (!mounted.current) return
      if (problem.status === 401) onSignedOutRef.current()
      setError(`Not saved. ${problem.message}`)
      setPhase('idle')
    }
  }

  useEffect(() => {
    if (phase !== 'loading' && phase !== 'scanning') return undefined
    let cancelled = false
    let raf = 0
    let lastTick = 0
    let idx = 0
    let holdSince = 0
    let basePose = null
    const vectors = []
    const doneSteps = []

    const run = async () => {
      let engine
      try {
        setPrompt('Loading face engine…')
        engine = await ensureFaceEngine()
      } catch {
        if (!cancelled) {
          setError('Could not load the face engine.')
          setPhase('idle')
        }
        return
      }
      if (cancelled) return
      setPhase('scanning')
      setStepIndex(0)
      setCaptured([])
      setPrompt(POSE_STEPS[0].label)

      const loop = async () => {
        if (cancelled) return
        const now = performance.now()
        if (now - lastTick >= 100 && video.current && video.current.readyState >= 2) {
          lastTick = now
          const analysis = analyzeFrame(engine, video.current, now)
          if (analysis.faceCount === 0) {
            holdSince = 0
            setPrompt('Center your face in the ring')
          } else if (analysis.faceCount > 1) {
            holdSince = 0
            setPrompt('Only one face at a time')
          } else if (analysis.pose.faceSpan < 0.11) {
            holdSince = 0
            setPrompt('Move closer to the camera')
          } else if (!analysis.pose.centered) {
            holdSince = 0
            setPrompt('Center your face in the ring')
          } else {
            const target = POSE_STEPS[idx]
            if (checkPoseStep(target.id, analysis.pose, basePose)) {
              if (!holdSince) holdSince = now
              setPrompt(`${target.label} — hold steady`)
              if (now - holdSince >= HOLD_MS) {
                if (target.id === 'center') basePose = analysis.pose
                const embedding = await extractEmbedding(engine, video.current, analysis.landmarks)
                if (cancelled) return
                vectors.push(embedding)
                doneSteps.push(target.id)
                setCaptured([...doneSteps])
                idx++
                holdSince = 0
                if (idx >= POSE_STEPS.length) {
                  saveVectors(vectors)
                  return
                }
                setStepIndex(idx)
                setPrompt(POSE_STEPS[idx].label)
              }
            } else {
              holdSince = 0
              setPrompt(target.label)
            }
          }
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }
    run()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [phase === 'loading' || phase === 'scanning', person.id]) // eslint-disable-line

  const startScan = () => {
    setError('')
    setStepIndex(0)
    setCaptured([])
    setPhase('loading')
  }

  const recordConsent = async () => {
    setPhase('saving')
    setError('')
    try {
      await api(`/admin/staff/${person.id}/face/consent`, { method: 'POST', body: { consent: true } })
      onSaved()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`Not recorded. ${problem.message}`)
      setPhase('idle')
    }
  }

  const remove = async () => {
    if (!(await confirm({ title: 'Remove face data?', message: `Face data for ${person.name} will be deleted.`, action: 'Remove face data' }))) return
    setPhase('saving')
    setError('')
    try {
      await api(`/admin/staff/${person.id}/face`, { method: 'DELETE' })
      onSaved()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`Not removed. ${problem.message}`)
      setPhase('idle')
    }
  }

  const busy = phase !== 'idle'
  const status = faceStatus(person)
  const needsConsent = person.hasFace && !person.faceConsentAt
  return (
    <Dialog title="Face data" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <small className={SMALL}>{person.name} · {person.code}</small>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        {!person.active && <p className={NOTE}>This person is turned off. Turn them on before adding or using face data.</p>}
        {person.active && needsConsent && <p className={NOTE}>There is no record of consent for this face data, so check-in does not use it. If the person consents, tick the box and record it. If not, remove the data.</p>}
        {person.faceConsentAt && <p className={SMALL}>Consent recorded by {person.faceConsentBy} on {new Date(person.faceConsentAt).toLocaleString('en-GB')}.</p>}
        <div className="relative grid place-items-center w-full max-w-[280px] mx-auto aspect-[3/4] overflow-hidden rounded-2xl text-center bg-[#0b0d0e] text-[#d7dcde] border border-line/50">
          <video ref={video} autoPlay playsInline muted aria-label="Camera preview"
            className="absolute inset-0 w-full h-full object-cover -scale-x-100"
            onLoadedMetadata={() => setCameraReady(true)} />
          <PoseRing stepIndex={phase === 'scanning' ? stepIndex : -1} captured={captured} />
          <p className="absolute bottom-3 inset-x-3 mx-auto w-fit max-w-[calc(100%-24px)] px-3 py-1 rounded-full bg-black/85 text-white text-[13px] font-semibold" role="status">
            {cameraProblem || prompt}
          </p>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} />
          This person has consented to store face data for attendance.
        </label>
        <p className={NOTE}>Only mathematical face embeddings from 5 head angles are saved. Camera images are discarded immediately.</p>
        {error && <p className={ERROR} role="alert">{error}</p>}
        <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
          <div className="flex items-center flex-wrap gap-2.5">
            {person.active && needsConsent && (
              <button type="button" className={BTN_PRIMARY} disabled={busy || !consent} onClick={recordConsent}>Record consent</button>
            )}
            <button type="button" className={needsConsent ? BTN : BTN_PRIMARY} disabled={busy || !cameraReady || !consent || !person.active} onClick={startScan}>
              <Icon name="face" />
              {phase === 'loading' ? 'Loading…' : phase === 'scanning' ? `Scanning (${captured.length}/5)…` : phase === 'saving' ? 'Saving…' : person.hasFace ? 'Re-enroll face' : 'Start guided scan'}
            </button>
            {person.hasFace && (
              <button type="button" className={BTN} disabled={busy} onClick={remove}>Remove face data</button>
            )}
          </div>
          <button type="button" className={BTN} onClick={onClose}>Close</button>
        </div>
      </div>
      {confirmWindow}
    </Dialog>
  )
}

export default function People({ group, onSignedOut }) {
  const [q, setQ] = useState('')
  const [wanted, setWanted] = useState(BATCH)
  const [editing, setEditing] = useState(null)
  const [cardTarget, setCardTarget] = useState(null)
  const [faceTarget, setFaceTarget] = useState(null)
  const [photoTarget, setPhotoTarget] = useState(null)
  const load = useLoad(`/admin/staff?${new URLSearchParams({ q, group: group.id, limit: wanted })}`, onSignedOut)
  const loaded = load.data?.rows.length ?? 0
  const total = load.data?.total ?? 0
  const more = () => setWanted((current) => nextWanted(current, loaded, total, BATCH))
  return (
    <>
      <Heading title="Data" actions={<button type="button" className={BTN_PRIMARY} onClick={() => setEditing({})}><Icon name="add" size={18} />Add person</button>}>
        People in {group.name}, their card codes and face data status.
      </Heading>
      <LoadState load={load} />
      <div className={PANEL}>
        <div className="p-4 border-b border-line flex items-center justify-between flex-wrap gap-3">
          <SearchField label="Search ID, name or class" placeholder="Search ID, name or class" value={q} onChange={(next) => { setQ(next); setWanted(BATCH) }} />
          {load.data && <small className={SMALL}>{load.data.total} total</small>}
        </div>
        {load.data && (
          <ScrollList key={q} rows={8} label="People" loaded={loaded} total={total} onMore={more}>
            <table className={TABLE}>
              <thead><tr><th className={TH}>ID</th><th className={TH}>Name</th><th className={TH}>Class</th><th className={TH}>Card code</th><th className={TH}>Face</th><th className={TH}>Photo</th><th className={TH}><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {load.data.rows.map((p) => (
                  <tr key={p.id}>
                    <td className={TD}>{p.code}</td>
                    <td className={`${TD} font-medium text-ink`}>{p.name}{!p.active && <> <Badge tone="">Removed</Badge></>}</td>
                    <td className={TD}>{p.class || '—'}</td>
                    <td className={TD}>
                      <button type="button" className={STATUS_BTN} aria-label={`Set card code for ${p.name}`} onClick={() => setCardTarget(p)}>
                        <Badge tone={p.cardCode ? 'success' : 'warning'}>{p.cardCode ? `Available · …${p.cardCode.slice(-4)}` : 'Not available'}</Badge>
                        <Icon name="edit" size={14} />
                      </button>
                    </td>
                    <td className={TD}>
                      <button type="button" className={STATUS_BTN} aria-label={`Set face data for ${p.name}`} onClick={() => setFaceTarget(p)}>
                        <Badge tone={faceStatus(p).tone}>{faceStatus(p).label}</Badge>
                        <Icon name="edit" size={14} />
                      </button>
                    </td>
                    <td className={TD}>
                      <button type="button" className={STATUS_BTN} aria-label={`Set photo for ${p.name}`} onClick={() => setPhotoTarget(p)}>
                        {p.photo ? <Avatar src={photoURL(p)} name={p.name} className="w-9 h-9 rounded-lg text-xs" /> : <Badge tone="">Not added</Badge>}
                        <Icon name="edit" size={14} />
                      </button>
                    </td>
                    <td className={TD}><button type="button" className={BTN_SMALL} aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>Edit</button></td>
                  </tr>
                ))}
                {load.data.rows.length === 0 && <tr><td className={TD} colSpan="7">Nobody matches.</td></tr>}
              </tbody>
            </table>
          </ScrollList>
        )}
      </div>
      {editing && <PersonDialog group={group} person={editing} onClose={() => setEditing(null)} onSignedOut={onSignedOut} onSaved={() => { setEditing(null); load.reload() }} />}
      {cardTarget && <CardCodeDialog person={cardTarget} onClose={() => setCardTarget(null)} onSignedOut={onSignedOut} onSaved={() => { setCardTarget(null); load.reload() }} />}
      {photoTarget && <PhotoDialog person={photoTarget} onClose={() => setPhotoTarget(null)} onSignedOut={onSignedOut} onSaved={() => { setPhotoTarget(null); load.reload() }} />}
      {faceTarget && <FaceDialog person={faceTarget} onClose={() => setFaceTarget(null)} onSignedOut={onSignedOut} onSaved={() => { setFaceTarget(null); load.reload() }} />}
    </>
  )
}
