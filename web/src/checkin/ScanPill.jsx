// A status pill that grows into a scan animation, following the feel of Glance (decision D-010).
// It only draws the state it is given. A future face engine decides the state.
const STATES = {
  unavailable: { text: 'Face not set up', open: false },
  searching: { text: 'Looking for a face', open: true },
  checking: { text: 'Checking it is a real person', open: true },
  success: { text: 'Done', open: true },
  failed: { text: 'Not recognised', open: true },
}

export default function ScanPill({ state, preview }) {
  const { text, open } = STATES[state]
  return (
    <div className={`pill ${state}${open ? ' open' : ''}`} role="status">
      {open && (
        <svg viewBox="0 0 64 64" className="scan" aria-hidden="true">
          <path className="corners" d="M8 20v-6a6 6 0 0 1 6-6h6M44 8h6a6 6 0 0 1 6 6v6M56 44v6a6 6 0 0 1-6 6h-6M20 56h-6a6 6 0 0 1-6-6v-6" />
          {state === 'success' ? <path className="tick" d="M20 33l9 9 16-19" />
            : state === 'failed' ? <path className="tick" d="M22 22l20 20M42 22L22 42" />
              : <path className="face-lines" d="M23 25v5M41 25v5M32 27v10h-3M23 43c5 5 13 5 18 0" />}
          <circle className="orbit" cx="32" cy="32" r="28" />
        </svg>
      )}
      <span>{text}{preview && <small>Animation preview only</small>}</span>
    </div>
  )
}
