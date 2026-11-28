import { useEffect, useRef, useState } from 'react'
import Icon from '../ui/Icon.jsx'
import ScanPill from './ScanPill.jsx'

// No face engine exists yet (decision P-02: a pilot comes first). This view shows the
// camera and the Glance-style status pill, and never claims to recognise anyone.
// Adding ?preview=1 to the address lets the owner see the animation on its own.
const PREVIEW = new URLSearchParams(window.location.search).has('preview')
const STEPS = [['searching', 1600], ['checking', 2000], ['success', 1800]]

export default function FaceView({ active, choose, methods }) {
  const video = useRef(null)
  const [cameraProblem, setCameraProblem] = useState('')
  const [step, setStep] = useState(-1)

  useEffect(() => {
    if (!active) return undefined
    let stream
    let stopped = false
    const start = async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('unavailable')
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
        if (stopped) stream.getTracks().forEach((t) => t.stop())
        else if (video.current) video.current.srcObject = stream
        setCameraProblem('')
      } catch (error) {
        setCameraProblem(error.name === 'NotAllowedError' ? 'Camera permission is off.' : 'No camera is available.')
      }
    }
    start()
    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [active])

  useEffect(() => {
    if (step < 0) return undefined
    const timer = setTimeout(() => setStep(step + 1 < STEPS.length ? step + 1 : -1), STEPS[step][1])
    return () => clearTimeout(timer)
  }, [step])

  return (
    <>
      <div className="stage camera">
        <video ref={video} autoPlay playsInline muted aria-label="Camera preview" />
        <ScanPill state={step < 0 ? 'unavailable' : STEPS[step][0]} preview={step >= 0} />
        {cameraProblem && <p className="camera-note">{cameraProblem}</p>}
      </div>
      <div className="hint">
        <strong>Face check-in is not set up yet</strong>
        <small>It will be added after the face test. Use another check-in method.</small>
      </div>
      <div className="pair">
        {methods.includes('card') && <button type="button" className="button primary" onClick={() => choose('card')}><Icon name="card" />Use card</button>}
        {methods.includes('manual') && <button type="button" className="button" onClick={() => choose('manual')}><Icon name="edit" />Manual entry</button>}
      </div>
      {PREVIEW && (
        <button type="button" className="button small" onClick={() => setStep(0)} disabled={step >= 0}>
          Preview the animation (nobody is recognised)
        </button>
      )}
    </>
  )
}
