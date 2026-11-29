// Shared Tailwind utility presets.
export const BTN =
  'button inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 py-2 border border-control rounded-lg bg-panel text-ink text-sm font-semibold no-underline transition-colors duration-150 hover:enabled:bg-subtle hover:enabled:border-muted/50 focus-within:outline-3 focus-within:outline-link focus-within:outline-offset-2'

export const BTN_PRIMARY =
  'button inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 py-2 border border-primary rounded-lg bg-primary text-white text-sm font-semibold no-underline transition-colors duration-150 hover:enabled:bg-primary-hover hover:enabled:border-primary-hover focus-within:outline-3 focus-within:outline-link focus-within:outline-offset-2'

export const BTN_SMALL =
  'button inline-flex items-center justify-center gap-1.5 min-h-[32px] px-2.5 py-1 border border-control rounded-lg bg-panel text-ink text-[13px] font-semibold no-underline transition-colors duration-150 hover:enabled:bg-subtle hover:enabled:border-muted/50 focus-within:outline-3 focus-within:outline-link focus-within:outline-offset-2'

export const ICON_BTN =
  'inline-flex items-center justify-center w-[38px] min-h-[38px] p-0 border border-control rounded-lg bg-panel text-ink transition-colors duration-150 hover:enabled:bg-subtle hover:enabled:border-muted/50'

export const FIELD =
  'min-h-[40px] max-w-full px-3 py-2 border border-control rounded-lg bg-panel text-ink text-[15px] font-normal transition hover:border-muted/60 focus:border-primary focus:ring-3 focus:ring-primary/15 outline-none aria-[invalid=true]:border-danger'

export const FIELD_LABEL =
  'flex flex-col gap-1.5 text-[13px] font-semibold text-ink [&>input]:w-full [&>textarea]:w-full'

export const TRIGGER =
  'min-h-[40px] w-full max-w-full px-3 py-2 border border-control rounded-lg bg-panel text-ink text-[15px] font-normal flex items-center justify-between gap-3 min-w-[180px] text-left transition hover:enabled:border-primary disabled:opacity-60 [&_span]:min-w-0 [&_span]:[overflow-wrap:anywhere] [&_svg]:shrink-0 [&_svg]:text-muted'

export const PANEL = 'min-w-0 bg-panel border border-line rounded-xl'
export const BLOCK = 'min-w-0 bg-panel border border-line rounded-xl p-5'

export const ALERT = 'flex items-center flex-wrap gap-3 py-3 px-4 rounded-lg border border-warning/30 bg-warning-soft text-warning text-sm'
export const NOTE = 'flex items-center gap-3 py-3 px-4 rounded-lg border border-info/25 bg-info-soft text-ink text-[13px]'
export const ERROR = 'text-danger text-sm font-semibold'
export const SMALL = 'text-[13px] text-muted'
export const EMPTY = 'p-6 border border-dashed border-control rounded-xl text-center text-muted text-sm'

export const TABLE_WRAP = 'relative overflow-x-auto'
export const TABLE = 'w-full min-w-[640px] border-collapse [&_tbody_tr:last-child_td]:border-b-0 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-subtle/50'
export const TH = 'px-4 py-3 bg-subtle/70 border-b border-line text-left text-xs font-medium text-muted tabular-nums whitespace-nowrap'
export const TD = 'px-4 py-3 border-b border-line/80 text-left text-sm tabular-nums'

export const SEGMENTED =
  'inline-flex flex-wrap p-1 rounded-lg bg-subtle border border-line gap-0.5 [&_button]:min-h-[32px] [&_button]:px-3 [&_button]:py-1 [&_button]:border-0 [&_button]:rounded-md [&_button]:bg-transparent [&_button]:text-muted [&_button]:text-[13px] [&_button]:font-medium [&_button]:transition [&_button:hover]:text-ink [&_button[aria-pressed=true]]:bg-panel [&_button[aria-pressed=true]]:text-ink [&_button[aria-pressed=true]]:font-semibold'

export const STATUS_BTN =
  'inline-flex items-center gap-1.5 min-h-[32px] px-1.5 py-1 border border-transparent rounded-full bg-transparent text-inherit text-left transition-colors hover:bg-subtle hover:border-line [&_svg]:text-muted [&_svg]:opacity-65 hover:[&_svg]:opacity-100 hover:[&_svg]:text-ink'

export const CHOICE_LIST =
  'flex flex-col gap-1 min-h-0 overflow-y-auto p-1 [&_button]:flex [&_button]:shrink-0 [&_button]:items-center [&_button]:justify-between [&_button]:gap-3 [&_button]:min-h-[42px] [&_button]:px-3 [&_button]:py-2 [&_button]:border [&_button]:border-transparent [&_button]:rounded-lg [&_button]:bg-transparent [&_button]:text-ink [&_button]:text-left [&_button:hover]:bg-subtle [&_button[aria-selected=true]]:bg-primary-soft [&_button[aria-selected=true]]:text-primary [&_button[aria-selected=true]]:font-semibold'

export const DIALOG =
  'w-[min(520px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] p-0 overflow-hidden border border-line rounded-xl bg-panel text-ink shadow-xl'

export const SECRET = 'block max-w-full px-3.5 py-2.5 border border-line rounded-lg bg-subtle text-sm font-mono [overflow-wrap:anywhere] select-all'
export const TOPBAR = 'topbar flex items-center justify-between flex-wrap gap-3 min-h-[60px] px-6 py-2.5 bg-panel border-b border-line'
export const LOGIN_BG =
  'bg-[linear-gradient(rgba(12,14,18,.35),rgba(12,14,18,.65)),url(/login-background.jpg)] bg-cover bg-center bg-fixed bg-surface'
