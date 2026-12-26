import { CheckCircle2, KeyRound, Lock, Plug } from 'lucide-react'
import type { FormEvent } from 'react'

interface Props {
  provider: string
  onProvider: (p: string) => void
  apiKey: string
  onApiKey: (v: string) => void
  integration: { configured: boolean; enabled: boolean; keyHint: string | null }
  saving: boolean
  onSave: (e: FormEvent) => void
}

export function SettingsPage({ provider, onProvider, apiKey, onApiKey, integration, saving, onSave }: Props) {
  return (
    <>
      <div className="page-header animate-in">
        <div><p className="eyebrow">Settings</p><h1>Connect external parties / tools</h1><p className="subtitle">Bring your own AI provider key for the scoped Smart Bell assistant.</p></div>
      </div>
      <div className="settings-grid animate-in">
        <section className="section" style={{ marginBottom: 0 }} data-tour="external-tools">
          <div className="row space" style={{ marginBottom: 16 }}>
            <div className="row" style={{ gap: 10 }}><span className="state-icon"><Plug size={20} aria-hidden="true" /></span><h2>AI provider integration</h2></div>
            {integration.configured ? <span className="chip chip-success"><CheckCircle2 size={13} aria-hidden="true" /> Connected {integration.keyHint}</span> : <span className="chip">Not connected</span>}
          </div>
          {integration.configured && <div className="banner banner-success" style={{ marginBottom: 16 }}><CheckCircle2 size={16} aria-hidden="true" /> Encrypted key saved for this tenant. The raw key is never returned to the browser.</div>}
          <form onSubmit={onSave} className="dialog-body">
            <div className="field">
              <label htmlFor="ai-provider">Provider</label>
              <select id="ai-provider" className="input" value={provider} onChange={(e) => onProvider(e.target.value)}>
                <option value="openai">OpenAI</option><option value="gemini">Gemini</option><option value="anthropic">Anthropic</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-key">API key</label>
              <input id="ai-key" type="password" className="input" autoComplete="off" placeholder="Paste provider key (write-only)" value={apiKey} onChange={(e) => onApiKey(e.target.value)} />
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Stored with AES-256-GCM on the backend; decrypted in memory only per request.</span>
            </div>
            <div><button type="submit" className="btn btn-primary" disabled={saving || apiKey.length < 8}><KeyRound size={16} aria-hidden="true" /> {saving ? 'Saving...' : 'Save encrypted key'}</button></div>
          </form>
        </section>
        <section className="section" style={{ marginBottom: 0 }} data-tour="guardrails">
          <h2 style={{ marginBottom: 16 }}>Guardrails</h2>
          <ol className="steps">
            <li><span className="step-num">1</span><span><strong>Scope:</strong> only Smart Bell timetables, overrides, mute toggles, device status and docs.</span></li>
            <li><span className="step-num">2</span><span><strong>Tenant isolation:</strong> every read and draft uses the verified session tenant.</span></li>
            <li><span className="step-num">3</span><span><strong>Approval:</strong> proposed diffs appear in Ask For Help and apply only on approval.</span></li>
            <li><span className="step-num">4</span><span><strong>Limits &amp; audit:</strong> per-tenant rate limit and an audit log of drafts and approvals.</span></li>
          </ol>
          <p className="row" style={{ gap: 6, marginBlockStart: 20, fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}><Lock size={14} aria-hidden="true" /> Admin role required</p>
        </section>
      </div>
    </>
  )
}
