import { useCallback, useEffect, useState } from 'react'
import { adminPath, findScreen, screenSlug } from '../lib/adminRoute.js'
import { api } from '../lib/api.js'
import { Credit, ThemeButton } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import { BTN, BTN_SMALL, ERROR, SMALL, TOPBAR } from '../ui/styles.js'
import Report from './Report.jsx'
import Attendance from './Attendance.jsx'
import Institution from './Institution.jsx'
import Login from './Login.jsx'
import People from './People.jsx'
import ScreenPicker from './ScreenPicker.jsx'
import Screens from './Screens.jsx'
import Settings from './Settings.jsx'
import Today from './Today.jsx'

const PAGES = [
  ['today', 'Today', 'home', Today],
  ['attendance', 'Attendance', 'calendar', Attendance],
  ['report', 'Report', 'analytics', Report],
  ['data', 'Data', 'people', People],
  ['settings', 'Settings', 'edit', Settings],
  ['screens', 'Screens', 'computer', Screens],
  // Only a whole admin sees this one. The server enforces that too.
  ['institution', 'Institution', 'shield', Institution],
]

export default function AdminApp({ path, route, go }) {
  // undefined while checking, null when signed out
  const [user, setUser] = useState(undefined)
  const [problem, setProblem] = useState('')

  const check = useCallback(() => {
    setProblem('')
    api('/auth/me').then(setUser).catch((error) => (error.status === 401 ? setUser(null) : setProblem(error.message)))
  }, [])
  useEffect(check, [check])

  const signedOut = useCallback(() => setUser(null), [])
  const isAdmin = user?.role === 'admin' || user?.role === 'screen_admin'

  // The server only lists the groups this admin may manage.
  const [groups, setGroups] = useState(null)
  const [groupId, setGroupId] = useState(() => Number(sessionStorage.getItem('mas.adminGroup')))
  const reloadGroups = useCallback(async () => {
    try {
      setGroups(await api('/admin/groups'))
    } catch (error) {
      if (error.status === 401) setUser(null)
      else setProblem(error.message)
    }
  }, [])
  useEffect(() => {
    if (isAdmin) reloadGroups()
    else setGroups(null)
  }, [isAdmin, user?.username, reloadGroups])
  const selectGroup = useCallback((id) => {
    sessionStorage.setItem('mas.adminGroup', id)
    setGroupId(Number(id))
  }, [])

  // The address says which screen and panel. It is worked out before any early return,
  // because the effect below has to run on every draw.
  const whole = user?.role === 'admin'
  const group = groups?.rows.length ? findScreen(groups.rows, route.screen, groupId) : null
  const panel = route.panel === 'institution' && !whole ? 'today' : route.panel
  const slug = group ? screenSlug(group, groups.rows) : ''
  // An address that is old, short, or names a screen this admin may not manage is put right.
  const shownPath = group ? adminPath(slug, panel) : path
  useEffect(() => {
    if (!group) return
    if (route.screen !== null || panel !== 'institution') selectGroup(group.id)
    if (path !== shownPath) go(shownPath, { replace: true })
  }, [group?.id, path, shownPath]) // eslint-disable-line

  const signOut = async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
      go('/')
    } catch (error) {
      setProblem(`Could not sign out. ${error.message}`)
    }
  }

  if (problem && !user) {
    return (
      <div className="flex flex-col min-h-dvh">
        <div className="w-[min(440px,calc(100%-32px))] mt-[8vh] mx-auto mb-auto bg-panel border border-line rounded-2xl shadow-sm flex flex-col gap-4 p-6">
          <p className={ERROR} role="alert">{problem}</p>
          <button type="button" className={BTN} onClick={check}>Try again</button>
        </div>
        <Credit admin />
      </div>
    )
  }
  if (user === undefined) return <div className="flex flex-col min-h-dvh"><p className="p-6 text-muted">Loading…</p></div>
  if (user === null) return <Login onSignedIn={setUser} go={go} />
  if (!isAdmin) {
    return (
      <div className="flex flex-col min-h-dvh">
        <div className="w-[min(440px,calc(100%-32px))] mt-[8vh] mx-auto mb-auto bg-panel border border-line rounded-2xl shadow-sm flex flex-col gap-4 p-6">
          <p>This account can approve manual check-ins but cannot use the admin panel.</p>
          <button type="button" className={BTN} onClick={signOut}>Sign out</button>
        </div>
        <Credit admin />
      </div>
    )
  }

  if (!group) return <div className="flex flex-col min-h-dvh"><p className="p-6 text-muted" role="status">{problem || 'Loading…'}</p></div>
  const pages = PAGES.filter(([key]) => whole || key !== 'institution')
  const [, title, , Page] = pages.find(([key]) => key === panel)
  return (
    <div className="flex flex-col min-h-dvh">
      <div className="shell admin flex-1 grid grid-cols-[80px_minmax(0,1fr)] w-full">
        {/* Icons only, always. Each icon's name shows as a tip and is read to screen readers. */}
        <aside className="sidebar sticky top-0 self-start h-dvh overflow-x-hidden overflow-y-auto flex flex-col items-center gap-4 py-4 bg-side border-r border-line">
          <div className="shrink-0 w-11 h-11 aspect-square rounded-xl bg-white border border-line/70 shadow-xs grid place-items-center overflow-hidden p-1">
            <img className="w-full h-full aspect-square object-contain" src="/mitc-icon.png" alt="MITC, Maitreyawira Attendance System" width="36" height="36" />
          </div>
          <nav className="shrink-0 flex flex-col items-center gap-1.5 w-full px-3" aria-label="Admin sections">
            {pages.map(([key, label, icon]) => (
              <a key={key} href={adminPath(slug, key)}
                className="nav-item flex items-center justify-center w-11 h-11 rounded-xl text-muted transition-colors hover:bg-subtle hover:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary"
                aria-label={label} data-tip={label} aria-current={key === panel ? 'page' : undefined}
                onClick={(e) => { e.preventDefault(); go(adminPath(slug, key)) }}>
                <Icon name={icon} size={20} />
              </a>
            ))}
          </nav>
          <button type="button"
            className="button bottom shrink-0 inline-flex items-center justify-center w-11 h-11 mt-auto rounded-xl border border-line bg-panel text-muted shadow-xs transition-colors hover:bg-subtle hover:text-ink"
            onClick={signOut} aria-label="Sign out to check-in" data-tip="Sign out to check-in">
            <Icon name="logout" size={20} />
          </button>
        </aside>
        <div className="flex flex-col min-w-0">
          <header className={`${TOPBAR} sticky top-0 z-10 px-8 max-[900px]:px-4`}>
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">Admin</span>
              <span className="text-muted/60">/</span>
              {panel !== 'institution' && (
                <>
                  <span className="text-muted">{group.name}</span>
                  <span className="text-muted/60">/</span>
                </>
              )}
              <strong className="font-semibold text-ink">{title}</strong>
            </div>
            <div className="flex items-center flex-wrap gap-3">
              {/* Inline group switcher for whole admins on screen-scoped pages. */}
              {whole && panel !== 'institution' && (
                <ScreenPicker groups={groups.rows} selected={group.id}
                  onSelect={(id) => go(adminPath(screenSlug(groups.rows.find((g) => g.id === id), groups.rows), panel))} />
              )}
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-subtle border border-line/70 text-xs font-medium text-muted">
                {user.username} · {whole ? 'Whole admin' : 'Screen admin'}
              </span>
              {/* Signs out as well, so that nobody at a shared screen can get back into the panel. */}
              <button type="button" className={`back-to-kiosk ${BTN_SMALL}`} onClick={signOut} data-tip="Signs you out and shows check-in">
                <Icon name="logout" size={16} />Back to kiosk
              </button>
              <ThemeButton />
            </div>
          </header>
          <main className="content flex flex-col gap-6 w-full max-w-[1280px] mx-auto py-7 px-8 max-[900px]:py-5 max-[900px]:px-4">
            {problem && <p className={ERROR} role="alert">{problem}</p>}
            <Page key={`${panel}-${group.id}`} group={group} groups={groups.rows} defaults={groups.defaults} user={user}
              selectGroup={selectGroup} reloadGroups={reloadGroups} navigate={(target) => go(adminPath(slug, target))} onSignedOut={signedOut} />
          </main>
          {/* The footer sits beside the sidebar, so the sidebar can stay in place to the very bottom. */}
          <div className="mt-auto"><Credit admin /></div>
        </div>
      </div>
    </div>
  )
}
