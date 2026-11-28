import { useEffect } from 'react'
import { Credit } from '../ui/common.jsx'

// DESIGN.MD Part E. The contact link appears only when a verified address is configured
// (decision P-10). Until then this page does not pass the release checklist.
const SUPPORT = import.meta.env.VITE_SUPPORT_EMAIL

export default function NotFound({ go }) {
  useEffect(() => {
    const before = document.title
    document.title = '404 Page not found · Maitreyawira Attendance System'
    return () => {
      document.title = before
    }
  }, [])
  return (
    <div className="page lost">
      <main className="lost-card">
        <img className="lost-logo" src="/mitc-logo.png" alt="MITC" width="142" height="48" />
        <svg className="loop" viewBox="0 0 120 60" aria-hidden="true">
          <path d="M60 30C48 10 14 6 14 30s34 20 46 0 46-24 46 0-34 20-46 0Z" />
        </svg>
        <p className="lost-code">404</p>
        <h1>Stuck in a loop?</h1>
        <p>The page you are looking for has vanished.</p>
        <a className="button primary" href="/" onClick={(e) => { e.preventDefault(); go('/') }}>Back to Home</a>
        {SUPPORT && <p>Still lost? <a href={`mailto:${SUPPORT}`}>Contact us</a></p>}
      </main>
      <Credit />
    </div>
  )
}
