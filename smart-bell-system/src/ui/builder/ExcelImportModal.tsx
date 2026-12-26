import { useRef, useState } from 'react'
import Swal from 'sweetalert2'
import { AlertTriangle, FileSpreadsheet, Upload, X } from 'lucide-react'
import { api } from '../../lib/api'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { parseTimetableExcel, type TimetableImportPayload } from '../../lib/excelTimetable'

interface Props {
  onClose: () => void
  onImported: (id: string) => void
}

export function ExcelImportModal({ onClose, onImported }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, onClose, true)
  const inputRef = useRef<HTMLInputElement>(null)
  const [payload, setPayload] = useState<TimetableImportPayload | null>(null)
  const [className, setClassName] = useState('')
  const [academicPeriod, setAcademicPeriod] = useState('')
  const [preview, setPreview] = useState<{ summary?: Record<string, number>; conflicts?: { code: string; severity: string; message: string }[] } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setPreview(null)
    try {
      const parsed = await parseTimetableExcel(file, { className: className.trim() || undefined, academicPeriod: academicPeriod.trim() || undefined })
      setPayload(parsed)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const send = async (confirm: boolean) => {
    if (!payload) return
    setBusy(true)
    setError('')
    try {
      if (!confirm) {
        const res = await api.importTimetableExcel({ ...payload, confirm: false })
        setPreview(res.preview || { summary: res.summary, conflicts: res.conflicts })
        return
      }
      const ok = await Swal.fire({ title: 'Import timetable?', text: 'The imported timetable is saved as a new draft. It will not change the active bell schedule.', icon: 'question', showCancelButton: true, confirmButtonText: 'Import' })
      if (!ok.isConfirmed) return
      const saved = await api.importTimetableExcel({ ...payload, confirm: true })
      onImported(String(saved.timetable?._id || ''))
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(false) }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Import timetable from Excel">
      <div className="modal-card sched-modal" ref={ref}>
        <div className="modal-head"><div><div className="eyebrow">Excel import</div><h2>Import timetable from Excel</h2></div><button type="button" className="btn-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
        <div className="modal-body">
          <p className="builder-meta">Supports a weekly grid with day columns and HH:MM–HH:MM rows, or a flat table with Day, StartTime, EndTime, Class, Subject, Teacher, Room. Break rows use explicit time ranges.</p>
          <div className="sched-field-row">
            <label className="sched-field"><span>Default class (grid format)</span><input className="input" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="e.g. 10-A" /></label>
            <label className="sched-field"><span>Academic period</span><input className="input" value={academicPeriod} onChange={(e) => setAcademicPeriod(e.target.value)} placeholder="e.g. Term 1 2026" /></label>
          </div>
          <button type="button" className="btn" onClick={() => inputRef.current?.click()}><Upload size={15} /> Choose .xlsx / .xls file</button>
          <input ref={inputRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void pickFile(e.target.files?.[0])} />
          {payload && <div className="banner banner-success"><FileSpreadsheet size={15} /> <div><strong>{payload.name}</strong> · {payload.days.length} days · {payload.periods.length} periods · {payload.breaks.length} breaks · {payload.occurrences.length} occurrences{payload.warnings.length ? ` · ${payload.warnings.length} warnings` : ''}<ul>{payload.warnings.slice(0, 6).map((w, i) => <li key={i}>{w}</li>)}</ul></div></div>}
          {preview && <div className={`banner ${preview.conflicts?.some((c) => c.severity === 'blocking') ? 'banner-error' : 'banner-success'}`}><AlertTriangle size={15} /><div><strong>Validation preview</strong><ul>{(preview.conflicts || []).slice(0, 10).map((c, i) => <li key={i}><code>{c.code}</code> {c.message}</li>)}</ul></div></div>}
          {error && <div className="banner banner-error" role="alert"><AlertTriangle size={15} /> {error}</div>}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" disabled={!payload || busy} onClick={() => void send(false)}>Preview validation</button>
          <button type="button" className="btn btn-primary" disabled={!payload || busy} onClick={() => void send(true)}>Import as draft</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
