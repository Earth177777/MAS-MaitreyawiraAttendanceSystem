import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api.js'
import { createCardReader } from '../lib/cardReader.js'
import { createOutbox } from '../lib/outbox.js'
import { createTapGate } from '../lib/tapGate.js'
import AdminGate from './AdminGate.jsx'
import { Badge, Brand, Credit, ThemeButton } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import { Slideshow, useBanners } from './Banners.jsx'
import FaceView from './FaceView.jsx'
import InfoPanel from './InfoPanel.jsx'
import ManualView from './ManualView.jsx'
import Pairing from './Pairing.jsx'
import Result from './Result.jsx'

// Offline check-in is a desktop feature (decision P-16). The desktop app serves these screens from app://.
const DESKTOP = window.location.protocol === 'app:'
const DEFAULT_IDLE_SECONDS = 45
const POLL_MS = 15_000
const CODE_KEY = 'mas.screenCode'
const CONFIG_KEY = 'mas.config'

const savedConfig = () => {
  try {
    return JSON.parse(localStorage.getItem(CONFIG_KEY))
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
  const [config, setConfig] = useState(savedConfig)
  const [recent, setRecent] = useState([])
  const [online, setOnline] = useState(true)
  const [problem, setProblem] = useState(null)
  const [chosen, setMethod] = useState('face')
  // Only the methods this screen group allows are offered.
  const settings = config?.settings
  const methods = [['face', 'Face', settings?.showFace], ['card', 'Card', settings?.allowCard], ['manual', 'Manual', settings?.allowManual]]
    .filter(([, , on]) => on ?? true)
  const method = methods.some(([key]) => key === chosen) ? chosen : methods[0][0]
  const idleSeconds = settings?.idleSeconds ?? DEFAULT_IDLE_SECONDS
  const [idle, setIdle] = useState(false)
  const [activity, setActivity] = useState(0)
  const [result, setResult] = useState(null)
  const [waiting, setWaiting] = useState({ pending: [], rejected: [] })
  const replies = useRef(new Map())

  const send = useCallback(async (event) => {
    const reply = await api('/kiosk/events', { method: 'POST', token: code, body: { ...event, sentAt: new Date().toISOString() } })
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
      setRecent((await api('/kiosk/recent', { token: code })).rows)
    } catch (error) {
      if (error.status === 401) setProblem({ unapproved: true, message: 'This screen is not approved any more.' })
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

  const wake = useCallback(() => {
    setIdle(false)
    setActivity((n) => n + 1)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setIdle(true)
      setMethod('face')
      setResult(null)
    }, idleSeconds * 1000)
    return () => clearTimeout(timer)
  }, [activity, idleSeconds])

  useEffect(() => {
    if (!result || result.kind === 'sending') return undefined
    const timer = setTimeout(() => setResult(null), 6000)
    return () => clearTimeout(timer)
  }, [result])

  const cardAllowed = settings?.allowCard ?? true
  const tapCard = useCallback(async (cardNumber) => {
    if (!cardAllowed) {
      wake()
      setResult({ kind: 'error', message: 'Card check-in is switched off for this screen.' })
      return
    }
    wake()
    setMethod('card')
    setResult({ kind: 'sending' })
    const event = { id: crypto.randomUUID(), method: 'card', cardNumber, capturedAt: new Date().toISOString() }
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
  }, [cardAllowed, wake, outbox, send, poll, countWaiting])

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

  const choose = (next) => {
    setMethod(next)
    setResult(null)
  }
  const notUpdated = !online || waiting.pending.length > 0

  return (
    <div className="page" onPointerDown={wake}>
      <div className="shell">
        <header className="topbar">
          <Brand subtitle={config?.screen ?? 'Check-in screen'} onTap={onLogoTap} />
          <div className="row">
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
          <div className="alert" role="alert">
            <Icon name="alert" /><span>{problem.message}</span>
            {problem.unapproved && <button type="button" className="button small" onClick={unpair}>Connect again</button>}
          </div>
        )}
        {waiting.rejected.length > 0 && (
          <div className="alert" role="alert"><Icon name="alert" /><span>{waiting.rejected.length} saved check-in(s) were refused by the server. They are kept on this computer. Tell an admin.</span></div>
        )}

        <main className="kiosk">
          {idle && banners.length > 0 ? (
            <Slideshow images={banners} onWake={wake} />
          ) : (
            <InfoPanel settings={settings} timezone={config?.timezone} recent={recent} pending={waiting.pending} />
          )}

          <section className="login" aria-label="Check in">
            <h2>Check in or out</h2>
            <div className="segmented three" style={{ gridTemplateColumns: `repeat(${methods.length}, 1fr)` }} role="group" aria-label="Check-in method">
              {methods.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={method === key} onClick={() => choose(key)}>
                  <Icon name={key === 'manual' ? 'edit' : key} />{label}
                </button>
              ))}
            </div>
            <div aria-live="polite" className="view">
              {result ? <Result result={result} onDone={() => choose('face')} />
                : method === 'face' ? <FaceView active={!idle} choose={choose} methods={methods.map(([key]) => key)} />
                  : method === 'card' ? (
                    <>
                      <div className="stage tap"><div><Icon name="card" size={112} /><strong>Hold your card to the reader</strong></div></div>
                      {!DESKTOP && !online && <p className="error">No connection. The website cannot record cards right now.</p>}
                    </>
                  ) : <ManualView online={online} submit={manual} />}
            </div>
          </section>
        </main>
      </div>
      <Credit />
    </div>
  )
}
