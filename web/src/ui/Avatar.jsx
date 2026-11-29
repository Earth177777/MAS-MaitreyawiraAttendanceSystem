import { useEffect, useState } from 'react'
import { apiImage } from '../lib/api.js'
import { initials } from '../lib/photo.js'

// A person's photo, or their initials when there is none. The name is written beside it
// wherever this is used, so screen readers skip the picture.
export default function Avatar({ src, name, className = '' }) {
  const [failed, setFailed] = useState('')
  return src && failed !== src
    ? <img src={src} alt="" loading="lazy" onError={() => setFailed(src)} className={`shrink-0 object-cover object-[center_20%] bg-subtle ${className}`} />
    : <span aria-hidden="true" className={`shrink-0 grid place-items-center bg-subtle border border-line text-muted font-semibold ${className}`}>{initials(name)}</span>
}

// On a check-in screen a photo is fetched with the screen's own key. version is empty when
// the person has none. missing means there is no picture to wait for.
export function useScreenPhoto(code, staffId, version) {
  const [result, setResult] = useState({ key: '', src: '' })
  const key = version ? `${staffId}-${version}` : ''
  useEffect(() => {
    if (!version) return undefined
    let stopped = false
    let url = ''
    const done = (src) => { if (!stopped) setResult({ key, src }) }
    apiImage(`/kiosk/photos/${staffId}?v=${version}`, code).then((blob) => {
      if (stopped) return
      if (blob) url = URL.createObjectURL(blob)
      done(url)
    }).catch(() => done('')) // without the photo, the name still shows
    return () => {
      stopped = true
      if (url) URL.revokeObjectURL(url)
      setResult({ key: '', src: '' })
    }
  }, [code, staffId, version, key])
  const ready = key !== '' && result.key === key
  return { src: ready ? result.src : '', missing: key === '' || (ready && result.src === '') }
}

export function ScreenAvatar({ code, staffId, version, name, className }) {
  const { src } = useScreenPhoto(code, staffId, version)
  return <Avatar src={src} name={name} className={className} />
}
