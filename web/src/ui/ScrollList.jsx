import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { boxHeight, listNote, nearEnd } from '../lib/scrollList.js'

// The rows of a table, a list, or a plain block of rows marked with data-rows.
const ROWS = 'tbody > tr, ul > li, [data-rows] > *'

// Shows `rows` rows and scrolls for the rest, so a long list never stretches the page.
// With onMore, scrolling near the end asks for more rows from the server.
export default function ScrollList({ rows = 5, label, loaded, total = loaded, onMore, children }) {
  const box = useRef(null)
  const [height, setHeight] = useState(null)

  const measure = () => {
    const el = box.current
    const top = el.getBoundingClientRect().top - el.scrollTop
    setHeight(boxHeight([...el.querySelectorAll(ROWS)].map((row) => Math.ceil(row.getBoundingClientRect().bottom - top)), rows))
  }
  useLayoutEffect(measure)
  // Rows change height when the window or the fonts do.
  useEffect(() => {
    const watcher = new ResizeObserver(measure)
    if (box.current.firstElementChild) watcher.observe(box.current.firstElementChild)
    return () => watcher.disconnect()
  }, []) // eslint-disable-line

  const note = listNote(loaded, total, rows)
  return (
    <>
      {/* A box that scrolls can be reached and scrolled with the keyboard. The table's
          column names stay in view while it does. */}
      <div ref={box} className="relative overflow-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-[1] [&_thead_th]:bg-subtle"
        style={height ? { maxHeight: height } : undefined}
        {...(height ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}
        onScroll={onMore ? (e) => { const el = e.currentTarget; if (nearEnd(el.scrollTop, el.clientHeight, el.scrollHeight)) onMore() } : undefined}>
        {children}
      </div>
      {note && <p className="px-4 py-2 border-t border-line text-xs text-muted">{note}</p>}
    </>
  )
}
