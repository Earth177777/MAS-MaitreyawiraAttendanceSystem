import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'

const CLUB = 'Maitreyawira Innovation Technology Club'

// Owner decision D-015: MITC is the main credit. The admin panel also names Webtinous as supervising collaborator.
export function Credit({ admin = false }) {
  return (
    <footer className="credit">
      <img src="/mitc-logo.png" alt="MITC" width="48" height="16" />
      {admin ? (
        <span>
          Made by {CLUB} (MITC) · In collaboration with and supervised by{' '}
          <a href="https://webtinous.com" target="_blank" rel="noopener noreferrer">Webtinous</a>
        </span>
      ) : <span>{CLUB}</span>}
      <span>© {new Date().getFullYear()}</span>
    </footer>
  )
}

export function Badge({ tone = '', children }) {
  return <span className={`badge ${tone}`}>{children}</span>
}

function LogoAndName() {
  return (
    <>
      <img src="/mitc-logo.png" alt="MITC" width="71" height="24" />
      <strong>Maitreyawira Attendance System</strong>
    </>
  )
}

export function Brand({ subtitle, onTap }) {
  return (
    <div className="brand">
      {onTap
        ? <button type="button" className="logo" onClick={onTap}><LogoAndName /></button>
        : <span className="logo"><LogoAndName /></span>}
      <small>{subtitle}</small>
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
    <button type="button" className="icon-button" onClick={toggle} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  )
}
