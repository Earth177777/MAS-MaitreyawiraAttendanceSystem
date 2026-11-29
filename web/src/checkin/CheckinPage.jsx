import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api.js'
import { createCardReader } from '../lib/cardReader.js'
import { LINES, nextLine } from '../lib/motivation.js'
import { slidesFor } from '../lib/slides.js'
import { scanGuide } from '../lib/scanGuide.js'
import { createOutbox } from '../lib/outbox.js'
import { createTapGate } from '../lib/tapGate.js'
import { Badge, Brand, Credit, ThemeButton } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import { BTN, ALERT, BTN_SMALL, ERROR, TOPBAR } from '../ui/styles.js'
import AdminGate from './AdminGate.jsx'
import { Slideshow, useBanners } from './Banners.jsx'
import FaceView from './FaceView.jsx'
import InfoPanel from './InfoPanel.jsx'
import ManualView from './ManualView.jsx'
import ScanGuide from './ScanGuide.jsx'
import Pairing from './Pairing.jsx'
import Result from './Result.jsx'

// Offline check-in is a desktop feature (decision P-16). The desktop app serves these screens from app://.
const DESKTOP = window.location.protocol === 'app:'
const DEFAULT_IDLE_SECONDS = 45
const POLL_MS = 15_000
const CODE_KEY = 'mas.screenCode'
const CONFIG_KEY = 'mas.config'
const FACES_KEY = 'mas.faces'

const savedJSON = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

export default function CheckinPage({ go }) {
  const [code, setCode] = useState(() => localStorage.getItem(CODE_KEY) ?? '')
  const pair = (value, config) => {
    localStorage.setItem(CODE_KEY, value)
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
    setCode(value)
  }
  const unpair = () => {
    localStorage.removeItem(CODE_KEY)
    localStorage.removeItem(CONFIG_KEY)
    localStorage.removeItem(FACES_KEY)
    setCode('') // waiting check-ins stay saved
  }
  const [gateOpen, setGateOpen] = useState(false)
  const gate = useMemo(() => createTapGate({ onOpen: () => setGateOpen(true) }), [])
  return (
    <>
      {code ? <Kiosk key={code} code={code} unpair={unpair} onLogoTap={gate.tap} /> : <Pairing onPaired={pair} onLogoTap={gate.tap} />}
      {gateOpen && <AdminGate screenKey={code} go={go} onClose={() => setGateOpen(false)} />}
    </>
  )
}

function Kiosk({ code, unpair, onLogoTap }) {
  const [config, setConfig] = useState(() => savedJSON(CONFIG_KEY))
  const [faces, setFaces] = useState(() => (DESKTOP ? savedJSON(FACES_KEY) : null) ?? [])
  const [recent, setRecent] = useState([])
  const [online, setOnline] = useState(true)
  const [problem, setProblem] = useState(null)
  // One scanner for everything. The admin's settings say which methods are on.
  const settings = config?.settings
  const allowed = { face: settings?.showFace ?? true, card: settings?.allowCard ?? true, manual: settings?.allowManual ?? true }
  const [manualOpen, setManualOpen] = useState(false)
  const [camera, setCamera] = useState('scanning')
  const [retry, setRetry] = useState(0)
  const idleSeconds = settings?.idleSeconds ?? DEFAULT_IDLE_SECONDS
  const [idle, setIdle] = useState(false)
  const [activity, setActivity] = useState(0)
  const [result, setResult] = useState(null)
  // A new motivation line after every check-in made on this screen.
  const [line, setLine] = useState(() => nextLine(-1))
  useEffect(() => {
    if (result?.kind === 'saved' || (result?.kind === 'server' && result.outcome === 'recorded')) setLine((previous) => nextLine(previous))
  }, [result])
  const [waiting, setWaiting] = useState({ pending: [], rejected: [] })
  const replies = useRef(new Map())

  const send = useCallback(async (event) => {
    // Strip client-only display fields (such as staffName) before posting to the strict JSON API.
    const { staffName: _ignored, ...payload } = event
    const reply = await api('/kiosk/events', { method: 'POST', token: code, body: { ...payload, sentAt: new Date().toISOString() } })
    // Only a real answer from the server counts as received.
    if (!reply.outcome) throw new ApiError(0, 'The server did not confirm the check-in.')
    return reply
  }, [code])

  const outbox = useMemo(() => (DESKTOP ? createOutbox({
    storage: localStorage,
    send: async (event) => { replies.current.set(event.id, await send(event)) },
  }) : null), [send])

  const countWaiting = useCallback(() => {
    if (outbox) setWaiting({ pending: outbox.pending(), rejected: outbox.rejected() })
  }, [outbox])

  const poll = useCallback(async () => {
    try {
      const fresh = await api('/kiosk/config', { token: code })
      localStorage.setItem(CONFIG_KEY, JSON.stringify(fresh))
      setConfig(fresh)
      setOnline(true)
      setProblem(null)
      if (outbox) await outbox.flush()
      const [recentRes, facesRes] = await Promise.all([
        api('/kiosk/recent', { token: code }),
        api('/kiosk/faces', { token: code }).catch(() => null),
      ])
      setRecent(recentRes.rows)
      if (facesRes?.rows) {
        setFaces(facesRes.rows)
        if (DESKTOP) localStorage.setItem(FACES_KEY, JSON.stringify(facesRes.rows))
      }
    } catch (error) {
      if (error.status === 401) {
        // A removed computer must not keep anyone's face data.
        localStorage.removeItem(FACES_KEY)
        setFaces([])
        setProblem({ unapproved: true, message: 'This screen is not approved any more.' })
      }
      else if (error.status === 409) setProblem({ message: error.message })
      else setOnline(false)
    } finally {
      countWaiting()
    }
  }, [code, outbox, countWaiting])

  useEffect(() => {
    poll()
    const timer = setInterval(poll, POLL_MS)
    window.addEventListener('online', poll)
    window.addEventListener('offline', poll)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', poll)
      window.removeEventListener('offline', poll)
    }
  }, [poll])

  const banners = useBanners(config?.banners, code, online)
  const slides = slidesFor(config && (config.banners ?? []), banners)

  const wake = useCallback(() => {
    setIdle(false)
    setActivity((n) => n + 1)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setIdle(true)
      setManualOpen(false)
      setResult(null)
    }, idleSeconds * 1000)
    return () => clearTimeout(timer)
  }, [activity, idleSeconds])

  useEffect(() => {
    if (!result || result.kind === 'sending') return undefined
    const timer = setTimeout(() => setResult(null), 6000)
    return () => clearTimeout(timer)
  }, [result])

  const submitEvent = useCallback(async (event) => {
    if (!outbox) {
      try {
        setResult({ kind: 'server', ...(await send(event)) })
        poll()
      } catch (error) {
        setResult({ kind: 'error', message: `Not recorded. ${error.message}` })
        if (error.status === 0) setOnline(false)
      }
      return
    }
    try {
      outbox.add(event)
    } catch {
      setResult({ kind: 'error', message: 'Not recorded. This computer could not save the check-in.' })
      return
    }
    countWaiting()
    // Do not keep the person waiting on a slow connection: the event is already saved.
    await Promise.race([outbox.flush(), new Promise((resolve) => setTimeout(resolve, 3000))])
    const reply = replies.current.get(event.id)
    replies.current.delete(event.id)
    countWaiting()
    if (reply) {
      setResult({ kind: 'server', ...reply })
      poll()
    } else if (outbox.rejected().some((e) => e.id === event.id)) {
      setResult({ kind: 'error', message: 'The server refused this check-in. Ask for manual entry.' })
    } else {
      setResult({ kind: 'saved' })
    }
  }, [outbox, send, poll, countWaiting])

  const cardAllowed = settings?.allowCard ?? true
  const tapCard = useCallback(async (cardNumber) => {
    if (!cardAllowed) {
      wake()
      setResult({ kind: 'error', message: 'Card check-in is switched off for this screen.' })
      return
    }
    wake()
    setManualOpen(false)
    setResult({ kind: 'sending' })
    await submitEvent({ id: crypto.randomUUID(), method: 'card', cardNumber, capturedAt: new Date().toISOString() })
  }, [cardAllowed, wake, submitEvent])

  const checkInFace = useCallback(async ({ staffId, staffName, matchScore }) => {
    wake()
    setResult({ kind: 'sending' })
    await submitEvent({ id: crypto.randomUUID(), method: 'face', staffId, staffName, matchScore, capturedAt: new Date().toISOString() })
  }, [wake, submitEvent])

  useEffect(() => {
    const reader = createCardReader({ onCard: tapCard })
    const keydown = (e) => {
      reader.handleKey(e)
      wake()
    }
    window.addEventListener('keydown', keydown, true)
    return () => window.removeEventListener('keydown', keydown, true)
  }, [tapCard, wake])

  const manual = async (fields) => {
    const reply = await send({ id: crypto.randomUUID(), method: 'manual', capturedAt: new Date().toISOString(), ...fields })
    setResult({ kind: 'server', manual: true, ...reply })
    poll()
  }

  const reset = () => {
    setManualOpen(false)
    setResult(null)
  }
  const openManual = () => {
    setResult(null)
    setManualOpen(true)
  }
  const hasFaces = faces.length > 0
  const guide = scanGuide(allowed, hasFaces ? camera : 'no-faces')
  const showForm = allowed.manual && (manualOpen || guide.show === 'form') && !result
  // A card that was not found, or a failed try, leaves manual entry as the last thing to try.
  const offerManual = allowed.manual && result && !result.manual && (result.outcome === 'unmatched' || result.kind === 'error')
  const notUpdated = !online || waiting.pending.length > 0

  return (
    <div className="flex flex-col h-dvh overflow-hidden bg-surface" onPointerDown={wake}>
      <div className="flex-1 min-h-0 flex flex-col w-full">
        <header className={TOPBAR}>
          <Brand subtitle={config?.screen ?? 'Check-in screen'} onTap={onLogoTap} />
          <div className="flex items-center gap-3">
            <span role="status">
              {notUpdated && (
                <Badge tone="warning">
                  Not updated · {DESKTOP ? `${waiting.pending.length} waiting to send` : 'no connection'}
                </Badge>
              )}
            </span>
            <ThemeButton />
          </div>
        </header>

        {problem && (
          <div className={`${ALERT} mx-6 mt-4 max-[900px]:mx-4`} role="alert">
            <Icon name="alert" /><span>{problem.message}</span>
            {problem.unapproved && <button type="button" className={BTN_SMALL} onClick={unpair}>Connect again</button>}
          </div>
        )}
        {waiting.rejected.length > 0 && (
          <div className={`${ALERT} mx-6 mt-4 max-[900px]:mx-4`} role="alert"><Icon name="alert" /><span>{waiting.rejected.length} saved check-in(s) were refused by the server. They are kept on this computer. Tell an admin.</span></div>
        )}

        {/* The scanner sits against the left edge, 9 wide by 16 tall: its width comes from the height of this
            area (cqh). It never gets narrower than 380 px, so on short screens it is a little wider than that.
            The information, or the idle banners, take the rest. Everything fits without scrolling the page. */}
        {/* The wrapper takes the space that is left, and the area is pinned to it. That gives the area a firm
            height, which cqh needs: a height from flex growing alone is read as 0. */}
        <div className="relative flex-1 min-h-0 flex flex-col">
        <main className="kiosk flex-1 min-h-0 grid w-full grid-cols-[auto_minmax(0,1fr)] [&>*:last-child]:m-6 compact:[&>*:last-child]:m-3 min-[901px]:absolute min-[901px]:inset-0 min-[901px]:grid-rows-[minmax(0,1fr)] min-[901px]:[container-type:size] min-[901px]:[&>*:last-child]:min-h-0 max-[900px]:flex max-[900px]:flex-col max-[900px]:[&>*:last-child]:shrink-0">
          <section className="flex flex-col gap-5 compact:gap-3 min-w-0 min-h-0 p-6 compact:p-4 bg-panel overflow-y-auto min-[901px]:w-[min(max(calc(100cqh*9/16),380px),50cqw)] min-[901px]:h-[100cqh] min-[901px]:border-r border-line max-[900px]:flex-1 max-[900px]:border-b" aria-label="Check in">
            <h2 className="text-lg compact:text-base font-semibold tracking-[-0.015em]">Check in or out</h2>
            <div className="flex-1 min-h-0 flex flex-col gap-4 compact:gap-2.5">
              {result ? (
                <>
                  <Result result={result} code={code} onDone={reset} />
                  {offerManual && <button type="button" className={BTN} onClick={openManual}><Icon name="edit" />Manual entry</button>}
                </>
              ) : showForm ? (
                <>
                  {guide.show !== 'form' && (
                    <button type="button" className={`${BTN} self-start`} onClick={reset}><Icon name="left" />Back to the scanner</button>
                  )}
                  <strong className="text-base font-semibold text-ink">Manual entry</strong>
                  <ManualView online={online} submit={manual} />
                </>
              ) : (
                <>
                  {guide.show === 'camera'
                    // The camera stays on while the banners show: face check-in is hands-free, so a
                    // face coming into view is what wakes the screen.
                    ? <FaceView active faces={faces} retry={retry} onState={setCamera} onMatch={checkInFace} onFace={wake} />
                    : (
                      <div className="relative flex-1 grid place-items-center min-h-[120px] overflow-hidden rounded-xl text-center border border-line bg-surface p-6 compact:p-3 text-muted">
                        <Icon name="card" size={72} />
                      </div>
                    )}
                  <ScanGuide guide={guide} onManual={openManual} onRetry={() => setRetry((n) => n + 1)} />
                  {allowed.card && !DESKTOP && !online && <p className={ERROR}>No connection. The website cannot record cards right now.</p>}
                </>
              )}
            </div>
          </section>

          {idle && slides.length > 0 ? (
            <Slideshow slides={slides} onWake={wake} />
          ) : (
            <InfoPanel code={code} motivation={LINES[line]} settings={settings} timezone={config?.timezone} recent={recent} pending={waiting.pending} />
          )}
        </main>
        </div>
      </div>
      <Credit />
    </div>
  )
}
