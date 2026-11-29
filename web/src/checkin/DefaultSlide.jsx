// One built-in banner. It is drawn by the app, not stored as a picture, so it stays sharp at
// any size and shows without a connection. Sizes follow the banner box (cqw, cqh).
const LOOKS = {
  mps: 'bg-[#1d3bb8] text-white',
  mitc: 'bg-[#f7f8fb] text-[#111827]',
  test: 'bg-[linear-gradient(135deg,#3654ea,#dc4aa0)] text-white',
}

export default function DefaultSlide({ slide, current }) {
  return (
    <span className={`slide absolute inset-0 [container-type:size] transition-opacity duration-800 ${current ? 'opacity-100' : 'opacity-0'} ${LOOKS[slide.id]}`}
      data-slide={slide.id} data-current={current ? '' : undefined}>
      <span className="flex h-full flex-col items-center justify-center gap-[min(4cqh,3cqw)] px-[7cqw] pb-[6cqh] text-center">
        {slide.logo && <img src={slide.logo} alt="" className="w-[min(26cqh,24cqw)] aspect-square rounded-2xl bg-white object-contain p-[1cqmin] border border-black/10" />}
        {slide.kicker && <span className="text-[clamp(11px,min(2.6cqw,5cqh),22px)] font-semibold uppercase tracking-[0.12em] opacity-80">{slide.kicker}</span>}
        <strong className="text-balance text-[clamp(20px,min(7cqw,13cqh),88px)] font-bold leading-[1.05] tracking-[-0.03em]">{slide.title}</strong>
        {slide.text && <span className="max-w-[28em] text-balance text-[clamp(12px,min(3cqw,6cqh),26px)] font-medium leading-snug opacity-85 [@container(max-height:200px)]:hidden">{slide.text}</span>}
        {slide.address && <span className="mt-[1cqh] rounded-full bg-white px-[1.1em] py-[0.35em] text-[clamp(15px,min(4.6cqw,9cqh),48px)] font-bold tracking-[-0.015em] text-[#1d3bb8]">{slide.address}</span>}
      </span>
    </span>
  )
}
