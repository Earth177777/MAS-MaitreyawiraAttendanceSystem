import { useRef } from 'react'
import Icon from './Icon.jsx'
import { FIELD } from './styles.js'

export default function SearchField({ label, placeholder, value, onChange }) {
  const input = useRef(null)
  return (
    <span className="relative inline-flex items-center min-w-[min(260px,100%)] [&>svg]:absolute [&>svg]:left-3.5 [&>svg]:text-muted [&>svg]:pointer-events-none">
      <Icon name="search" size={16} />
      <input ref={input} className={`${FIELD} appearance-none w-full py-2 pr-10 pl-10 [&::-webkit-search-cancel-button]:appearance-none`}
        type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" className="absolute right-1.5 grid place-items-center w-8 h-8 border-0 rounded-lg bg-transparent text-muted hover:text-ink hover:bg-subtle"
          aria-label="Clear the search" onClick={() => { onChange(''); input.current.focus() }}><Icon name="close" size={15} /></button>
      )}
    </span>
  )
}
