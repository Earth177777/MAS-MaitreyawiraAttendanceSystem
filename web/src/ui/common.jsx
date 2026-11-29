import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import { ICON_BTN } from './styles.js'

const CLUB = 'Maitreyawira Innovation Technology Club'

const BADGE_TONE = {
  '': 'bg-muted-soft text-muted',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  danger: 'bg-danger-soft text-danger',
}

// Owner decisions D-015 and D-051: MITC is the main credit and the developer. The admin panel also
// names Webtinous as co-developer.
export function Credit({ admin = false }) {
  return (
    <footer className="flex justify-center items-center flex-wrap gap-2 py-2.5 px-4 border-t border-line/80 bg-panel/80 text-xs text-muted">
      <img className="w-6 h-6 aspect-square p-0.5 rounded bg-white border border-line/50 object-contain shrink-0" src="/mitc-icon.png" alt="MITC" width="24" height="24" />
      {admin ? (
        <span>
          Made by {CLUB} (MITC) · Co-developed with{' '}
          <a className="text-link font-medium hover:underline" href="https://webtinous.com" target="_blank" rel="noopener noreferrer">Webtinous</a>
        </span>
      ) : <span>{CLUB}</span>}
      <span>© 2025</span>
    </footer>
  )
}

export function Badge({ tone = '', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap before:content-[''] before:w-1.5 before:h-1.5 before:rounded-full before:bg-current ${BADGE_TONE[tone] ?? BADGE_TONE['']}`}>
      {children}
    </span>
  )
}

function LogoAndName() {
  return (
    <>
      <span className="shrink-0 w-9 h-9 aspect-square rounded-lg bg-white border border-line/60 grid place-items-center overflow-hidden p-1">
        <img className="w-full h-full aspect-square object-contain" src="/mitc-icon.png" alt="MITC" width="32" height="32" />
      </span>
      <strong className="text-[16px] font-semibold leading-tight tracking-[-0.015em]">Maitreyawira Attendance System</strong>
    </>
  )
}

export function Brand({ subtitle, onTap }) {
  const logoClass = 'logo inline-flex items-center gap-3 py-0.5 px-0 border-0 bg-transparent text-inherit text-left cursor-default select-none touch-manipulation'
  return (
    <div className="brand flex items-center flex-wrap gap-x-3 gap-y-0.5 min-w-0">
      {onTap
        ? <button type="button" className={logoClass} onClick={onTap}><LogoAndName /></button>
        : <span className={logoClass}><LogoAndName /></span>}
      <small className="pl-3 border-l border-line text-[13px] font-medium text-muted">{subtitle}</small>
    </div>
  )
}

// Light is the default, because a check-in screen is read in daylight. The choice made here is remembered.
export function ThemeButton() {
  const [theme, setTheme] = useState(() => localStorage.getItem('mas.theme') ?? 'light')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('mas.theme', next)
    setTheme(next)
  }
  return (
    <button type="button" className={ICON_BTN} onClick={toggle} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
    </button>
  )
}
