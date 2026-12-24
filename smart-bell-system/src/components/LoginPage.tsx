import { Bell, Code2 } from 'lucide-react'

export function LoginPage() {
  return (
    <div className="centered-page animate-in">
      <div className="centered-card">
        <div className="state-icon" style={{ margin: '0 auto 16px', width: 56, height: 56 }}><Bell size={26} aria-hidden="true" /></div>
        <h1>Sign in to Smart Bell</h1>
        <p style={{ color: 'var(--color-text-secondary)', marginBlock: '8px 24px', fontSize: '0.875rem' }}>
          OAuth callbacks return to /dashboard with an HttpOnly session cookie.
        </p>
        <div className="dialog-body" style={{ alignItems: 'stretch' }}>
          <a className="btn btn-primary" href="/api/auth/google/start?next=/dashboard">Continue with Google</a>
          <a className="btn" href="/api/auth/github/start?next=/dashboard"><Code2 size={16} aria-hidden="true" /> Continue with GitHub</a>
        </div>
      </div>
    </div>
  )
}
