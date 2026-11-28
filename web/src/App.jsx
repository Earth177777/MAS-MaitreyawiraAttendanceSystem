import { useCallback, useEffect, useState } from 'react'
import AdminApp from './admin/AdminApp.jsx'
import CheckinPage from './checkin/CheckinPage.jsx'
import NotFound from './pages/NotFound.jsx'

// Keep this list in step with appPages in server/internal/httpapi/server.go.
const ADMIN_PAGES = ['/admin', '/admin/attendance', '/admin/people', '/admin/settings', '/admin/screens', '/admin/institution']

export default function App() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const back = () => setPath(window.location.pathname)
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  const go = useCallback((to) => {
    window.history.pushState(null, '', to)
    setPath(to)
  }, [])

  // The app opens on check-in. The admin panel is reached by tapping the logo 8 times.
  if (path === '/' || path === '/checkin') return <CheckinPage go={go} />
  if (ADMIN_PAGES.includes(path)) return <AdminApp path={path} go={go} />
  return <NotFound go={go} />
}
