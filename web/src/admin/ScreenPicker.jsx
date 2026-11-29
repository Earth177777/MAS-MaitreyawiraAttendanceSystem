// Compact inline screen-group switcher placed in the admin top header bar.
export default function ScreenPicker({ groups, selected, onSelect }) {
  return (
    <div className="screen-picker inline-flex items-center flex-wrap gap-0.5 p-1 rounded-[12px] bg-subtle border border-line/80" role="group" aria-label="Screen group">
      {groups.map((g) => (
        <button key={g.id} type="button"
          className="min-h-[32px] px-3 py-1 border-0 rounded-[8px] bg-transparent text-muted text-[13px] font-medium transition hover:text-ink aria-[pressed=true]:bg-panel aria-[pressed=true]:text-ink aria-[pressed=true]:shadow-xs aria-[pressed=true]:font-semibold"
          aria-pressed={g.id === selected} onClick={() => onSelect(g.id)}>{g.name}</button>
      ))}
    </div>
  )
}
