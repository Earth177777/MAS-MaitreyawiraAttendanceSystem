import {
  Add01Icon, Alert02Icon, Calendar03Icon, CheckmarkCircle02Icon, ComputerIcon, CreditCardIcon, FaceIdIcon, Home01Icon,
  Logout01Icon, Moon02Icon, PencilEdit02Icon, RefreshIcon, SecurityCheckIcon, Sun03Icon, Upload04Icon, UserMultipleIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

const ICONS = {
  add: Add01Icon, alert: Alert02Icon, calendar: Calendar03Icon, check: CheckmarkCircle02Icon, computer: ComputerIcon,
  card: CreditCardIcon, face: FaceIdIcon, home: Home01Icon, logout: Logout01Icon, moon: Moon02Icon, edit: PencilEdit02Icon,
  refresh: RefreshIcon, shield: SecurityCheckIcon, sun: Sun03Icon, upload: Upload04Icon, people: UserMultipleIcon,
}

export default function Icon({ name, size = 20 }) {
  return <HugeiconsIcon icon={ICONS[name]} size={size} strokeWidth={1.75} aria-hidden="true" />
}
