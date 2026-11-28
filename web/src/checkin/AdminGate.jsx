import SignInForm from '../admin/SignInForm.jsx'
import { Dialog } from '../admin/shared.jsx'

// Opened by tapping the logo 8 times. The server checks the sign-in; the taps only hide the door.
export default function AdminGate({ screenKey, onClose, go }) {
  return (
    <Dialog title="Admin passkey" onClose={onClose}>
      <SignInForm screenKey={screenKey} onSignedIn={() => go('/admin')} onCancel={onClose} cancelLabel="Cancel" />
    </Dialog>
  )
}
