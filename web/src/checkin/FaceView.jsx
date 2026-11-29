import { useEffect, useRef, useState } from 'react'
import { analyzeFrame, ensureFaceEngine, extractEmbedding } from '../lib/faceEngine.js'
import { checkPoseStep, createLivenessTracker, matchFace } from '../lib/faceMath.js'
import { createLookAround, isPartlySure } from '../lib/lookAround.js'
import { BTN_SMALL } from '../ui/styles.js'
import ScanPill from './ScanPill.jsx'

const PREVIEW = new URLSearchParams(window.location.search).has('preview')
const PREVIEW_STEPS = [['searching', 1600], ['checking', 2000], ['success', 1800]]
const SCAN_TIMEOUT_MS = 6000
const LOOK_AROUND_MS = 12000 // to turn left and right
const UNSURE_FRAMES = 3 // in a row on the same likely person, before asking to turn
const LOST_FRAMES = 3 // a face may drop out this long while turning

const RETRY_MS = 10000 // after a face is not recognised, scanning starts again by itself

// The camera and its status. It checks people in by itself; onState tells the screen what
// to say underneath: 'scanning', 'turn-left', 'turn-right', 'failed' or 'unavailable'.
// Changing `retry` scans again. onFace is called when someone comes into view.
export default function FaceView({ active, faces, retry, onState, onMatch, onFace }) {
  const video = useRef(null)
  const facesRef = useRef(faces)
  const onMatchRef = useRef(onMatch)
  facesRef.current = faces
  onMatchRef.current = onMatch

  const [cameraReady, setCameraReady] = useState(false)
  const [cameraProblem, setCameraProblem] = useState('')
  const [previewStep, setPreviewStep] = useState(-1)
  const [pill, setPill] = useState({ state: 'ready', subtitle: '' })
  const [attempt, setAttempt] = useState(0)
  const onStateRef = useRef(onState)
  onStateRef.current = onState
  const onFaceRef = useRef(onFace)
  onFaceRef.current = onFace

  useEffect(() => {
    if (!active) {
      setCameraReady(false)
      return undefined
    }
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
        setCameraReady(false)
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
    if (previewStep < 0) return undefined
    const timer = setTimeout(() => setPreviewStep(previewStep + 1 < PREVIEW_STEPS.length ? previewStep + 1 : -1), PREVIEW_STEPS[previewStep][1])
    return () => clearTimeout(timer)
  }, [previewStep])

  const hasFaces = (faces?.length ?? 0) > 0

  useEffect(() => {
    if (!active || !cameraReady || !hasFaces || previewStep >= 0) {
      if (!hasFaces) setPill({ state: 'unavailable', subtitle: '' })
      return undefined
    }
    let cancelled = false
    let raf = 0
    let doneTimer = 0
    let lastTick = 0
    let scanStartedAt = 0
    let lastUncertain = false
    let streakId = 0
    let streakCount = 0
    const liveness = createLivenessTracker()
    // The look left and right check, while one is under way.
    let around = null
    let aroundBase = null
    let aroundSince = 0
    let unsureId = 0
    let unsureCount = 0
    let lost = 0
    let seen = false
    const forget = () => {
      scanStartedAt = 0
      streakId = 0
      streakCount = 0
      around = null
      unsureId = 0
      unsureCount = 0
      liveness.reset()
    }
    const accept = (person, score) => {
      setPill({ state: 'success', subtitle: person.name })
      doneTimer = setTimeout(() => {
        if (!cancelled) onMatchRef.current({ staffId: person.staffId, staffName: person.name, matchScore: score })
      }, 450)
    }

    const run = async () => {
      let engine
      try {
        setPill({ state: 'loading', subtitle: '' })
        engine = await ensureFaceEngine()
      } catch {
        if (!cancelled) setPill({ state: 'unavailable', subtitle: 'Could not load face engine' })
        return
      }
      if (cancelled) return
      setPill({ state: 'ready', subtitle: '' })

      const loop = async () => {
        if (cancelled) return
        const now = performance.now()
        if (now - lastTick >= 110 && video.current && video.current.readyState >= 2) {
          lastTick = now
          const analysis = analyzeFrame(engine, video.current, now)
          if (analysis.faceCount === 1 && !seen) {
            seen = true
            onFaceRef.current?.()
          }
          if (analysis.faceCount === 0) {
            // A turning head can drop out for a moment. Longer than that starts over, so
            // that one person cannot finish another's check.
            if (!around || ++lost > LOST_FRAMES) {
              forget()
              seen = false
              lastUncertain = false
              setPill({ state: 'ready', subtitle: '' })
            }
          } else if (analysis.faceCount > 1) {
            forget()
            setPill({ state: 'searching', subtitle: 'One person at a time' })
          } else if (around) {
            lost = 0
            if (checkPoseStep(around.side(), analysis.pose, aroundBase)) {
              const emb = await extractEmbedding(engine, video.current, analysis.landmarks)
              if (cancelled) return
              const answer = around.observe(matchFace(emb, facesRef.current))
              if (answer.state === 'accepted') {
                accept(answer.person, answer.score)
                return
              }
              if (answer.state === 'rejected') {
                setPill({ state: 'failed', subtitle: 'The match was not certain' })
                return
              }
              setPill({ state: `turn-${answer.side}`, subtitle: '' })
            }
            if (now - aroundSince >= LOOK_AROUND_MS) {
              setPill({ state: 'failed', subtitle: 'The match was not certain' })
              return
            }
          } else {
            lost = 0
            if (!scanStartedAt) scanStartedAt = now
            const live = liveness.push({
              at: now,
              yaw: analysis.pose.yaw,
              pitch: analysis.pose.pitch,
              blinkScore: analysis.blinkScore,
            })
            if (!live.live) {
              setPill({ state: 'checking', subtitle: 'Move slightly or blink' })
            } else {
              const emb = await extractEmbedding(engine, video.current, analysis.landmarks)
              if (cancelled) return
              const res = matchFace(emb, facesRef.current)
              if (res.matched) {
                lastUncertain = false
                if (res.person.staffId === streakId) streakCount++
                else {
                  streakId = res.person.staffId
                  streakCount = 1
                }
                if (streakCount >= 2) {
                  accept(res.person, res.score)
                  return
                }
                unsureCount = 0
                setPill({ state: 'checking', subtitle: 'Confirming match…' })
              } else {
                lastUncertain = res.uncertain
                streakId = 0
                streakCount = 0
                const partly = isPartlySure(res)
                unsureCount = !partly ? 0 : res.candidate.staffId === unsureId ? unsureCount + 1 : 1
                unsureId = partly ? res.candidate.staffId : 0
                if (unsureCount >= UNSURE_FRAMES) {
                  // The likely person's name is not shown until the check has passed.
                  around = createLookAround(unsureId)
                  aroundBase = Math.abs(analysis.pose.yaw) <= 0.14 ? analysis.pose : { ...analysis.pose, yaw: 0 }
                  aroundSince = now
                  setPill({ state: 'turn-left', subtitle: '' })
                } else {
                  setPill({ state: 'checking', subtitle: res.uncertain ? 'Hold still' : 'Checking it is a real person' })
                }
              }
            }
            if (!around && now - scanStartedAt >= SCAN_TIMEOUT_MS) {
              setPill({ state: 'failed', subtitle: lastUncertain ? 'The match was not certain' : '' })
              return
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
      clearTimeout(doneTimer)
    }
  }, [active, cameraReady, hasFaces, previewStep, attempt, retry])

  const camera = cameraProblem || pill.state === 'unavailable' ? 'unavailable'
    : pill.state === 'failed' || pill.state.startsWith('turn-') ? pill.state : 'scanning'
  useEffect(() => onStateRef.current(camera), [camera])
  useEffect(() => {
    if (pill.state !== 'failed') return undefined
    const timer = setTimeout(() => {
      setPill({ state: 'ready', subtitle: '' })
      setAttempt((n) => n + 1)
    }, RETRY_MS)
    return () => clearTimeout(timer)
  }, [pill.state])
  // A retry asked for by the button clears the old answer at once.
  useEffect(() => {
    if (retry) setPill({ state: 'ready', subtitle: '' })
  }, [retry])

  // With no camera, the pill must not ask anyone to look at it.
  const shownState = previewStep >= 0 ? PREVIEW_STEPS[previewStep][0] : cameraProblem ? 'unavailable' : pill.state
  const shownSubtitle = previewStep >= 0 ? '' : pill.subtitle

  return (
    <>
      <div className="relative flex-1 grid place-items-center min-h-[140px] overflow-hidden rounded-xl text-center bg-[#090d14] text-[#d7dcde] border border-line">
        <video className="absolute inset-0 w-full h-full object-cover -scale-x-100" ref={video} autoPlay playsInline muted aria-label="Camera preview"
          onLoadedMetadata={() => setCameraReady(true)} />
        <ScanPill state={shownState} preview={previewStep >= 0} subtitle={shownSubtitle} />
        {cameraProblem && <p className="relative self-end mb-4 px-3.5 py-1.5 rounded-full bg-black/85 text-xs font-medium text-white border border-white/10">{cameraProblem}</p>}
      </div>
      {PREVIEW && (
        <button type="button" className={BTN_SMALL} onClick={() => setPreviewStep(0)} disabled={previewStep >= 0}>
          Preview the animation (nobody is recognised)
        </button>
      )}
    </>
  )
}
