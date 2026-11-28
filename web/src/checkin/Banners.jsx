import { useEffect, useRef, useState } from 'react'
import { apiImage } from '../lib/api.js'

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
export function Slideshow({ images, onWake }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (images.length < 2) return undefined
    const timer = setInterval(() => setTurn((n) => n + 1), SHOW_MS)
    return () => clearInterval(timer)
  }, [images.length])
  const current = turn % images.length

  return (
    <button type="button" className="banner" onClick={onWake} aria-label="Wake the screen">
      {images.map((src, i) => <img key={src} src={src} alt="" className={i === current ? 'shown' : ''} />)}
      {images.length > 1 && (
        <span className="marks" aria-hidden="true">
          {images.map((src, i) => <i key={src} className={i === current ? 'on' : ''} />)}
        </span>
      )}
    </button>
  )
}
