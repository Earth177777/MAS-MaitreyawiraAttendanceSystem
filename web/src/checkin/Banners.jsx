import { useEffect, useRef, useState } from 'react'
import { apiImage } from '../lib/api.js'
import DefaultSlide from './DefaultSlide.jsx'

const SHOW_MS = 8000

// Downloads each banner once. `online` is a dependency so a failed download is tried again later.
export function useBanners(ids, code, online) {
  const [images, setImages] = useState([])
  const cache = useRef(new Map())
  const key = (ids ?? []).join(',')

  useEffect(() => {
    let stopped = false
    const wanted = key ? key.split(',') : []
    const load = async () => {
      for (const id of wanted) {
        if (cache.current.has(id)) continue
        try {
          const blob = await apiImage(`/kiosk/banners/${id}`, code)
          if (blob && !cache.current.has(id)) cache.current.set(id, URL.createObjectURL(blob))
        } catch {
          // The banner is decoration: check-in keeps working without it.
        }
      }
      if (stopped) return
      for (const [id, url] of cache.current) {
        if (wanted.includes(id)) continue
        URL.revokeObjectURL(url)
        cache.current.delete(id)
      }
      setImages(wanted.map((id) => cache.current.get(id)).filter(Boolean))
    }
    load()
    return () => {
      stopped = true
    }
  }, [key, code, online])

  return images
}

// Touching it wakes the screen, which also stops the slideshow.
export function Slideshow({ slides, onWake }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (slides.length < 2) return undefined
    const timer = setInterval(() => setTurn((n) => n + 1), SHOW_MS)
    return () => clearInterval(timer)
  }, [slides.length])
  const current = turn % slides.length
  // The dots turn dark over a pale banner.
  const [on, off] = slides[current]?.light ? ['bg-[#111827]', 'bg-[#111827]/25'] : ['bg-white', 'bg-white/35']

  return (
    <button type="button" className="relative min-h-0 max-[900px]:h-[24dvh] p-0 overflow-hidden border border-line rounded-xl bg-[#090d14]" onClick={onWake} aria-label="Wake the screen">
      {slides.map((slide, i) => (slide.src
        ? <img key={slide.id} src={slide.src} alt="" className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-800 ${i === current ? 'opacity-100' : 'opacity-0'}`} />
        : <DefaultSlide key={slide.id} slide={slide} current={i === current} />
      ))}
      {slides.length > 1 && (
        <span className="absolute left-0 right-0 bottom-4 flex justify-center gap-1.5" aria-hidden="true">
          {slides.map((slide, i) => <i key={slide.id} className={`w-7 h-1.5 rounded-full ${slides[current]?.light ? '' : 'shadow-[0_0_4px_rgba(0,0,0,.5)]'} ${i === current ? on : off}`} />)}
        </span>
      )}
    </button>
  )
}
