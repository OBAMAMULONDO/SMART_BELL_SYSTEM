import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { api, type AuthUser } from '../../lib/api'
import { ThemeToggle } from './ThemeToggle'

interface Props {
  onSuccess: (user: AuthUser) => void
  onDemo: () => void
  dark: boolean
  onThemeToggle: () => void
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

const errorMessages: Record<string, string> = {
  oauth_not_configured: 'Gmail sign-in is not configured on this server yet. Use email and password below.',
  access_denied: 'Gmail sign-in was cancelled.',
  invalid_oauth_state: 'Gmail sign-in expired. Please try again.',
}

export function LoginPage({ onSuccess, onDemo, dark, onThemeToggle }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(() => {
    const code = new URLSearchParams(window.location.search).get('error')
    return code ? (errorMessages[code] || 'Sign-in failed. Please try again.') : null
  })

  useEffect(() => { (mode === 'register' ? nameRef.current : emailRef.current)?.focus() }, [mode])

  const switchMode = (next: 'login' | 'register') => {
    setMode(next)
    setError(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const user = mode === 'register'
        ? await api.register(name, email, password)
        : await api.login(email, password)
      onSuccess(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page animate-in">
      <div className="auth-card">
        <div className="auth-head">
          <span className="brand-mark" aria-hidden="true"><Mail size={20} strokeWidth={2} /></span>
          <div className="auth-theme"><ThemeToggle dark={dark} onToggle={onThemeToggle} /></div>
        </div>
        <h1>{mode === 'register' ? 'Create your account' : 'Sign in to Smart Bell'}</h1>
        <p className="auth-subtitle">
          {mode === 'register' ? 'Set up your credentials to manage the timetable.' : 'Sign in to load your timetable and manage schedules.'}
        </p>

        {error && <div className="banner banner-error auth-error" role="alert">{error}</div>}

        <a className="btn auth-google" href="/api/auth/google/start?next=/dashboard">
          <GoogleMark />
          <span>Continue with Gmail</span>
        </a>

        <div className="auth-divider" aria-hidden="true"><span>or</span></div>

        <form className="auth-form" onSubmit={(e) => void submit(e)}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Name</label>
              <input id="auth-name" ref={nameRef} className="input" type="text" autoComplete="name" placeholder="Your full name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <div className="auth-input">
              <Mail size={16} aria-hidden="true" />
              <input id="auth-email" ref={emailRef} className="input" type="email" autoComplete="email" placeholder="you@school.edu" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <div className="auth-input">
              <Lock size={16} aria-hidden="true" />
              <input id="auth-password" className="input" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'} required minLength={mode === 'register' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="btn-icon auth-eye" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>
          <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
            <span>{busy ? 'Please wait...' : mode === 'register' ? 'Create account' : 'Sign in'}</span>
            {!busy && <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </form>

        <div className="auth-foot">
          {mode === 'login' ? (
            <p>Don&apos;t have an account? <button type="button" className="link-btn" onClick={() => switchMode('register')}>Create one</button></p>
          ) : (
            <p>Already have an account? <button type="button" className="link-btn" onClick={() => switchMode('login')}>Sign in</button></p>
          )}
          <button type="button" className="link-btn auth-demo" onClick={onDemo}>
            <ArrowLeft size={14} aria-hidden="true" /> Back to demo
          </button>
        </div>
      </div>
    </div>
  )
}
