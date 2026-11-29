// A status pill that grows into a scan animation, following the feel of Glance (decision D-010).
// It only draws the state it is given.
const STATES = {
  ready: { text: 'Look at the camera', open: false },
  loading: { text: 'Preparing face scan', open: false },
  unavailable: { text: 'Face scan is not available', open: false },
  searching: { text: 'Looking for a face', open: true },
  checking: { text: 'Checking it is a real person', open: true },
  'turn-left': { text: 'Turn your head left', open: true },
  'turn-right': { text: 'Now turn right', open: true },
  success: { text: 'Done', open: true },
  failed: { text: 'Not recognised', open: true },
}

const STROKE = {
  checking: 'stroke-[#8fa8ff]',
  success: 'stroke-[#74e0a2]',
  failed: 'stroke-[#ff9ba5]',
}

export default function ScanPill({ state, preview, subtitle }) {
  const { text, open } = STATES[state] ?? STATES.ready
  const settled = state === 'success' || state === 'failed'
  const note = subtitle || (preview ? 'Animation preview only' : '')
  return (
    <div
      className={`absolute top-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[90%] bg-black/85 border border-white/15 shadow-lg text-white text-[13px] font-semibold text-center transition-[min-width,padding] duration-350 ease-[cubic-bezier(.2,.9,.25,1.15)] ${open ? 'min-w-[230px] p-[18px] rounded-[34px] animate-[grow_.35s_cubic-bezier(.2,.9,.25,1.15)]' : 'min-w-[150px] py-2 px-[18px] rounded-full'}`}
      role="status">
      {open && (
        <svg viewBox="0 0 64 64" className={`w-[72px] h-[72px] fill-none stroke-[3] [stroke-linecap:round] [stroke-linejoin:round] ${STROKE[state] ?? 'stroke-[#eef1f2]'}`} aria-hidden="true">
          <path d="M8 20v-6a6 6 0 0 1 6-6h6M44 8h6a6 6 0 0 1 6 6v6M56 44v6a6 6 0 0 1-6 6h-6M20 56h-6a6 6 0 0 1-6-6v-6" />
          {state === 'success' ? <path className="stroke-[5] [stroke-dasharray:60] animate-[draw_.4s_ease-out]" d="M20 33l9 9 16-19" />
            : state === 'turn-left' ? <path className="stroke-[5] animate-pulse" d="M44 32H21M30 22L20 32l10 10" />
              : state === 'turn-right' ? <path className="stroke-[5] animate-pulse" d="M20 32h23M34 22l10 10-10 10" />
              : state === 'failed' ? <path className="stroke-[5] [stroke-dasharray:60] animate-[draw_.4s_ease-out]" d="M22 22l20 20M42 22L22 42" />
              : <path d="M23 25v5M41 25v5M32 27v10h-3M23 43c5 5 13 5 18 0" />}
          <circle className={`stroke-[1.5] origin-center ${settled ? '' : '[stroke-dasharray:40_136] animate-[spin_1.1s_linear_infinite]'}`} cx="32" cy="32" r="28" />
        </svg>
      )}
      <span>{text}{note && <small className="block text-[#b9c1c4] font-normal">{note}</small>}</span>
    </div>
  )
}
