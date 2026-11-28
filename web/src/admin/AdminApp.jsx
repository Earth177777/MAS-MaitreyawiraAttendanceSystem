import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Brand, Credit, ThemeButton } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import Attendance from './Attendance.jsx'
import Institution from './Institution.jsx'
import Login from './Login.jsx'
import People from './People.jsx'
import Screens from './Screens.jsx'
import Settings from './Settings.jsx'
import Today from './Today.jsx'

const PAGES = [
  ['/admin', 'Today', 'home', Today],
  ['/admin/attendance', 'Attendance', 'calendar', Attendance],
  ['/admin/people', 'People', 'people', People],
  ['/admin/settings', 'Settings', 'edit', Settings],
  ['/admin/screens', 'Screens', 'computer', Screens],
  // Only a whole admin sees this one. The server enforces that too.
  ['/admin/institution', 'Institution', 'shield', Institution],
]

export default function AdminApp({ path, go }) {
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
  const signOut = async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
      go('/')
    } catch (error) {
      setProblem(`Could not sign out. ${error.message}`)
    }
  }

  if (problem && !user) {
    return <div className="page"><div className="shell narrow stack pad"><p className="error" role="alert">{problem}</p><button type="button" className="button" onClick={check}>Try again</button></div><Credit admin /></div>
  }
  if (user === undefined) return <div className="page"><p className="pad">Loading…</p></div>
  if (user === null) return <Login onSignedIn={setUser} go={go} />
  if (!isAdmin) {
    return <div className="page"><div className="shell narrow stack pad"><p>This account can approve manual check-ins but cannot use the admin panel.</p><button type="button" className="button" onClick={signOut}>Sign out</button></div><Credit admin /></div>
  }

  if (!groups) return <div className="page"><p className="pad" role="status">{problem || 'Loading…'}</p></div>
  const whole = user.role === 'admin'
  const group = groups.rows.find((g) => g.id === groupId) ?? groups.rows[0]
  const pages = PAGES.filter(([to]) => whole || to !== '/admin/institution')
  const [, title, , Page] = pages.find(([to]) => to === path) ?? pages[0]
  return (
    <div className="page">
      <div className="shell admin">
        <aside className="sidebar">
          <Brand subtitle="Admin" />
          <nav aria-label="Admin sections">
            {pages.map(([to, label, icon]) => (
              <a key={to} href={to} className="nav-item" aria-current={to === path ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go(to) }}>
                <Icon name={icon} />{label}
              </a>
            ))}
          </nav>
          <button type="button" className="button bottom" onClick={signOut}><Icon name="logout" />Sign out to check-in</button>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div><small>Admin / </small><strong>{title}</strong></div>
            <div className="row">
              {whole ? (
                <label className="row"><small>Screen group</small>
                  <select className="field" value={group.id} onChange={(e) => selectGroup(e.target.value)}>{groups.rows.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
                </label>
              ) : <strong>{group.name}</strong>}
              <small>{user.username} · {whole ? 'Whole admin' : 'Screen admin'}</small><ThemeButton />
            </div>
          </header>
          <main className="content">
            {problem && <p className="error" role="alert">{problem}</p>}
            <Page key={`${path}-${group.id}`} group={group} groups={groups.rows} defaults={groups.defaults} user={user}
              selectGroup={selectGroup} reloadGroups={reloadGroups} onSignedOut={signedOut} />
          </main>
        </div>
      </div>
      <Credit admin />
    </div>
  )
}
