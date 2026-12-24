import { AlertCircle, BellOff, FileSpreadsheet, Loader2, RefreshCw } from 'lucide-react'

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="surface state-box animate-in" role="status" aria-live="polite">
      <div className="state-icon"><Loader2 size={24} className="spinner" aria-hidden="true" /></div>
      <p style={{ fontWeight: 600 }}>{label}</p>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="surface state-box animate-in" role="alert">
      <div className="state-icon" style={{ background: 'var(--color-error-bg)', color: 'var(--color-error-text)' }}>
        <AlertCircle size={24} aria-hidden="true" />
      </div>
      <h2>Could not load the schedule</h2>
      <p style={{ color: 'var(--color-error-text)', fontSize: '0.875rem' }}>{message}</p>
      <button type="button" className="btn btn-primary" onClick={onRetry}>
        <RefreshCw size={15} aria-hidden="true" /> Retry
      </button>
    </div>
  )
}

export function EmptyState({ onImport }: { onImport: () => void }) {
  return (
    <div className="section state-box animate-in">
      <div className="state-icon"><FileSpreadsheet size={24} aria-hidden="true" /></div>
      <h2>No timetable yet</h2>
      <p style={{ color: 'var(--color-text-secondary)', maxWidth: '42ch' }}>
        Import a Lantiv Excel export to populate the 10 chambers and set Monday as the weekly default.
      </p>
      <button type="button" className="btn btn-primary" onClick={onImport}>Import Excel timetable</button>
    </div>
  )
}

export function NotFoundState({ onHome }: { onHome: () => void }) {
  return (
    <div className="centered-page animate-in">
      <div className="centered-card state-box">
        <div className="state-icon"><BellOff size={24} aria-hidden="true" /></div>
        <div className="code-404" aria-hidden="true">404</div>
        <h1>This schedule page doesn't exist</h1>
        <p style={{ color: 'var(--color-text-secondary)' }}>Return to the dashboard to manage timetables and bells.</p>
        <button type="button" className="btn btn-primary" onClick={onHome}>Back to Dashboard</button>
      </div>
    </div>
  )
}
