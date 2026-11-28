import { Brand, Credit, ThemeButton } from '../ui/common.jsx'
import SignInForm from './SignInForm.jsx'

export default function Login({ onSignedIn, go }) {
  return (
    <div className="page login-page">
      <div className="corner"><ThemeButton /></div>
      <div className="shell narrow">
        <header className="topbar"><Brand subtitle="Admin sign-in" /></header>
        <div className="pad">
          <SignInForm screenKey={localStorage.getItem('mas.screenCode') ?? ''} onSignedIn={onSignedIn} onCancel={() => go('/')} cancelLabel="Back to check-in" />
        </div>
      </div>
      <Credit admin />
    </div>
  )
}
