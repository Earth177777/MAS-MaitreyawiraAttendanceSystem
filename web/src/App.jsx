import { useCallback, useEffect, useState } from 'react'
import AdminApp from './admin/AdminApp.jsx'
import CheckinPage from './checkin/CheckinPage.jsx'
import { parseAdminPath } from './lib/adminRoute.js'
import NotFound from './pages/NotFound.jsx'
import Overlays from './ui/Overlays.jsx'

function Pages() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const back = () => setPath(window.location.pathname)
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  // replace puts right the current address without adding a step to Back.
  const go = useCallback((to, { replace = false } = {}) => {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', to)
    setPath(to)
  }, [])

  // The app opens on check-in. The admin panel is reached by tapping the logo 8 times.
  if (path === '/' || path === '/checkin') return <CheckinPage go={go} />
  const adminRoute = parseAdminPath(path)
  if (adminRoute) return <AdminApp path={path} route={adminRoute} go={go} />
  return <NotFound go={go} />
}

export default function App() {
  return <><Pages /><Overlays /></>
}
