import { Brand, Credit, ThemeButton } from '../ui/common.jsx'
import { LOGIN_BG, TOPBAR } from '../ui/styles.js'
import SignInForm from './SignInForm.jsx'

export default function Login({ onSignedIn, go }) {
  return (
    <div className={`flex flex-col min-h-dvh ${LOGIN_BG}`}>
      <div className="fixed top-4 right-4 z-[2]"><ThemeButton /></div>
      <div className="w-[min(460px,calc(100%-32px))] m-auto bg-panel border border-line rounded-xl shadow-xl overflow-hidden flex flex-col">
        <header className={TOPBAR}><Brand subtitle="Admin sign-in" /></header>
        <div className="p-6">
          <SignInForm screenKey={localStorage.getItem('mas.screenCode') ?? ''} onSignedIn={onSignedIn} onCancel={() => go('/')} cancelLabel="Back to check-in" />
        </div>
      </div>
      <Credit admin />
    </div>
  )
}
