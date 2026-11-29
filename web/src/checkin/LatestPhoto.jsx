import { useScreenPhoto } from '../ui/Avatar.jsx'

// The photo of the person who checked in last, beside the clock.
export default function LatestPhoto({ code, person }) {
  const { src, missing } = useScreenPhoto(code, person.staffId, person.photo)
  return (
    <figure className="latest-photo shrink-0 flex flex-col items-center gap-2 compact:gap-1.5 w-[clamp(150px,calc(30vh-115px),240px)] max-[900px]:w-20 m-0 text-center">
      <div className="grid place-items-center w-[clamp(96px,calc(30vh-115px),240px)] max-[900px]:w-full aspect-[4/5] overflow-hidden rounded-xl border border-line bg-surface">
        {src ? <img src={src} alt={`Photo of ${person.name}`} className="w-full h-full object-cover object-[center_20%]" />
          : missing ? <span className="px-2 text-sm max-[900px]:text-[11px] font-medium text-muted">Photo not available</span>
            : null}
      </div>
      <figcaption className="w-full min-w-0">
        <span className="block text-base compact:text-sm max-[900px]:text-xs font-semibold text-ink truncate">{person.name}</span>
        <span className="block text-xs text-muted max-[900px]:hidden">Latest {person.direction === 'out' ? 'check-out' : 'check-in'} · {person.time}</span>
      </figcaption>
    </figure>
  )
}
