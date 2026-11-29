import {
  Add01Icon, Alert02Icon, Analytics01Icon, Calendar03Icon, CheckmarkCircle02Icon, ComputerIcon, CreditCardIcon,
  Download04Icon, FaceIdIcon, Home01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon,
  Clock01Icon, MinusSignIcon, Search01Icon, Tick02Icon, Logout01Icon, Moon02Icon, PencilEdit02Icon,
  RefreshIcon, SecurityCheckIcon, Sun03Icon, Upload04Icon, UserMultipleIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

const ICONS = {
  add: Add01Icon, alert: Alert02Icon, analytics: Analytics01Icon, calendar: Calendar03Icon,
  check: CheckmarkCircle02Icon, computer: ComputerIcon, card: CreditCardIcon, download: Download04Icon,
  face: FaceIdIcon, home: Home01Icon, logout: Logout01Icon, moon: Moon02Icon, edit: PencilEdit02Icon,
  down: ArrowDown01Icon, left: ArrowLeft01Icon, right: ArrowRight01Icon, close: Cancel01Icon,
  clock: Clock01Icon, minus: MinusSignIcon, search: Search01Icon, tick: Tick02Icon,
  refresh: RefreshIcon, shield: SecurityCheckIcon, sun: Sun03Icon, upload: Upload04Icon, people: UserMultipleIcon,
}

export default function Icon({ name, size = 20 }) {
  return <HugeiconsIcon icon={ICONS[name]} size={size} strokeWidth={1.75} aria-hidden="true" />
}
