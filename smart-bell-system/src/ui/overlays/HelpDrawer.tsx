import { useRef, useState } from 'react'
import { Minus, Send, Sparkles, X } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import type { Draft } from '../../lib/api'
import { DAYS } from '../../lib/schedule'

export interface ChatMessage { role: 'user' | 'assistant'; text: string; drafts?: Draft[] }

interface Props {
  messages: ChatMessage[]
  busy: boolean
  onSend: (prompt: string) => void
  onApprove: (draft: Draft, approve: boolean) => void
  onMinimize: () => void
  onClose: () => void
}

const QUICK_ACTIONS = ['Draft Exam Schedule', 'Mute Friday Break', 'Check Overrides', 'Auto-balance Chambers']

export function HelpDrawer({ messages, busy, onSend, onApprove, onMinimize, onClose }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [prompt, setPrompt] = useState('')
  useFocusTrap(ref, onClose)
  const submit = () => { if (!prompt.trim() || busy) return; onSend(prompt.trim()); setPrompt('') }

  return (
    <aside className="drawer" ref={ref} role="dialog" aria-modal="true" aria-labelledby="help-title" data-tour="help-drawer">
      <div className="drawer-head">
        <div className="row" style={{ gap: 8 }}>
          <div><h3 id="help-title">Ask For Help - Smart Bell AI</h3><p style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Scoped timetable assistant</p></div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn-icon" aria-label="Minimize assistant" onClick={onMinimize}><Minus size={18} aria-hidden="true" /></button>
          <button type="button" className="btn-icon" aria-label="Close assistant" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
      </div>
      <div className="drawer-body">
        <div className="toolbar-group" role="group" aria-label="Quick actions">
          {QUICK_ACTIONS.map((q) => <button key={q} type="button" className="pill" disabled={busy} onClick={() => onSend(q)}><Sparkles size={13} aria-hidden="true" /> {q}</button>)}
        </div>
        <div className="banner banner-warning" style={{ marginBlockStart: 16 }}>Answers cover Smart Bell timetables, overrides, muting, device status and docs. Nothing changes live until you approve a diff.</div>
        <div className="chat-list" role="log" aria-live="polite" aria-label="Assistant conversation">
          {messages.map((m, i) => (
            <div key={i}>
              <div className={`chat-msg ${m.role}`}>
                <span className="who">{m.role === 'user' ? 'You' : 'Assistant'}</span>{m.text}
              </div>
              {(m.drafts || []).map((d, j) => (
                <div className="diff-card" key={j}>
                  <strong>Proposed change</strong>
                  <div>{d.action === 'update_default' ? `All days · Chamber ${d.periodNumber}` : `${DAYS[(d.dayOfWeek || 1) - 1]} · Chamber ${d.periodNumber}`}</div>
                  <pre>{JSON.stringify(d.patch, null, 2)}</pre>
                  <div className="row" style={{ gap: 8 }}>
                    <button type="button" className="btn btn-primary" onClick={() => onApprove(d, true)}>Approve &amp; Apply</button>
                    <button type="button" className="btn" onClick={() => onApprove(d, false)}>Reject</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="drawer-foot">
        <div className="row" style={{ gap: 8 }}>
          <label className="sr-only" htmlFor="help-prompt">Ask the assistant</label>
          <input id="help-prompt" data-tour="help-prompt" className="input" style={{ flex: 1 }} placeholder="Ask AI to edit timetable, add overrides..." value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit() }} />
          <button type="button" className="btn btn-primary" disabled={busy || !prompt.trim()} onClick={submit} aria-label="Send message"><Send size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </aside>
  )
}
