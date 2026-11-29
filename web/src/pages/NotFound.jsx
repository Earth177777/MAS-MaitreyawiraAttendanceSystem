import { useEffect } from 'react'
import { Credit } from '../ui/common.jsx'
import { BTN_PRIMARY } from '../ui/styles.js'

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
    <div className="flex flex-col min-h-dvh justify-center items-center gap-4 p-6 bg-surface">
      <main className="relative flex flex-col items-center gap-4 w-[min(460px,100%)] py-10 px-8 text-center bg-panel border border-line rounded-xl overflow-hidden before:content-[''] before:absolute before:inset-x-8 before:top-0 before:h-1 before:rounded-b before:bg-gradient-to-r before:from-brand-blue before:via-brand-purple before:to-brand-pink">
        <img className="w-16 h-16 aspect-square p-1.5 rounded-2xl bg-white object-contain border border-line/60 shrink-0" src="/mitc-icon.png" alt="MITC" width="64" height="64" />
        <svg className="w-[120px] fill-none stroke-brand-purple stroke-[5] [stroke-linecap:round] animate-[drift_6s_ease-in-out_infinite_alternate]" viewBox="0 0 120 60" aria-hidden="true">
          <path d="M60 30C48 10 14 6 14 30s34 20 46 0 46-24 46 0-34 20-46 0Z" />
        </svg>
        <p className="text-[80px] font-semibold leading-none tracking-[-0.05em] bg-gradient-to-r from-brand-blue via-brand-purple to-brand-pink bg-clip-text text-transparent">404</p>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold leading-[1.2] tracking-[-0.02em] text-ink">Stuck in a loop?</h1>
          <p className="text-sm text-muted">The page you are looking for has vanished.</p>
        </div>
        <a className={`${BTN_PRIMARY} mt-1`} href="/" onClick={(e) => { e.preventDefault(); go('/') }}>Back to Home</a>
        {SUPPORT && <p className="text-sm text-muted">Still lost? <a className="text-link font-medium underline" href={`mailto:${SUPPORT}`}>Contact us</a></p>}
      </main>
      <div className="[&_footer]:border-0 [&_footer]:bg-transparent"><Credit /></div>
    </div>
  )
}
