import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Eye, FileImage, FileSpreadsheet, FileText, Printer, X } from 'lucide-react'
import { api, type ReportModel } from '../../lib/api'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import type { Workspace } from '../../lib/scheduling'

type ReportType = 'school' | 'class' | 'teacher' | 'room' | 'subjects' | 'workload' | 'activities' | 'conflicts'

interface Props {
  workspace: Workspace
  timetableId: string
  onClose: () => void
}

const REPORTS: { id: ReportType; label: string }[] = [
  { id: 'school', label: 'Complete School Timetable' },
  { id: 'class', label: 'Individual Class Timetable' },
  { id: 'teacher', label: 'Individual Teacher Timetable' },
  { id: 'room', label: 'Room Timetable' },
  { id: 'subjects', label: 'Subject Report' },
  { id: 'workload', label: 'Teacher Workload Report' },
  { id: 'activities', label: 'Scheduled Activities Report' },
  { id: 'conflicts', label: 'Unscheduled & Conflict Report' },
]

function safeName(v: string) { return v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'report' }

export function ReportsModal({ workspace, timetableId, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, onClose, true)
  const [type, setType] = useState<ReportType>('school')
  const [source, setSource] = useState<'published' | 'draft'>('published')
  const [classId, setClassId] = useState(workspace.classes[0]?.id || '')
  const [teacherId, setTeacherId] = useState(workspace.teachers[0]?._id || '')
  const [roomId, setRoomId] = useState(workspace.rooms[0]?.id || '')
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape')
  const [showTeacherNames, setShowTeacherNames] = useState(true)
  const [showRoomNames, setShowRoomNames] = useState(true)
  const [showSubjectCodes, setShowSubjectCodes] = useState(false)
  const [showBreaks, setShowBreaks] = useState(true)
  const [color, setColor] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [htmlPreview, setHtmlPreview] = useState('')
  const [modelMeta, setModelMeta] = useState<ReportModel['meta'] | null>(null)

  const params = useMemo(() => ({
    type, timetableId, source, orientation, pageSize: 'A4',
    classId: type === 'class' ? classId : undefined,
    teacherId: type === 'teacher' ? teacherId : undefined,
    roomId: type === 'room' ? roomId : undefined,
    showTeacherNames, showRoomNames, showSubjectCodes, showBreaks, color,
  }), [type, timetableId, source, orientation, classId, teacherId, roomId, showTeacherNames, showRoomNames, showSubjectCodes, showBreaks, color])

  const filenameBase = useMemo(() => {
    const entity = type === 'class' ? (workspace.classes.find(c => c.id === classId)?.name || 'class')
      : type === 'teacher' ? (workspace.teachers.find(t => t._id === teacherId)?.fullName || 'teacher')
      : type === 'room' ? (workspace.rooms.find(r => r.id === roomId)?.name || 'room')
      : 'school'
    return `${safeName(type)}-${safeName(entity)}-${safeName(workspace.name || 'timetable')}`
  }, [type, classId, teacherId, roomId, workspace])

  const loadPreview = async () => {
    setBusy('preview'); setError('')
    try {
      const res = await api.getReportModel(params)
      const model = res.model
      setModelMeta(model.meta)
      const html = await fetchHtml(params)
      setHtmlPreview(html)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy('') }
  }

  async function fetchHtml(p: Record<string, unknown>) {
    return api.fetchReportHtml(p as Record<string, string | number | boolean | undefined>)
  }

  useEffect(() => {
    const t = window.setTimeout(() => { void loadPreview() }, 0)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const download = async (format: 'pdf'|'xlsx'|'csv'|'html') => {
    setBusy(format); setError('')
    try {
      const ext = format === 'xlsx' ? 'xlsx' : format
      await api.downloadReport({ ...params, format }, `${filenameBase}.${ext}`)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy('') }
  }

  const printPreview = () => {
    const w = window.open('', '_blank')
    if (!w) { setError('Popup blocked. Allow popups to print.'); return }
    w.document.write(htmlPreview || '<p>No preview loaded</p>')
    w.document.close()
    w.focus()
    setTimeout(() => { w.print() }, 300)
  }

  const exportPng = async () => {
    setBusy('png'); setError('')
    try {
      const html = htmlPreview || await fetchHtml(params)
      const iframe = document.createElement('iframe')
      iframe.style.position = 'fixed'; iframe.style.left = '-9999px'; iframe.style.width = orientation === 'landscape' ? '1400px' : '1000px'; iframe.style.height = '2000px'
      document.body.appendChild(iframe)
      const doc = iframe.contentDocument!
      doc.open(); doc.write(html); doc.close()
      await new Promise(r => setTimeout(r, 350))
      const node = doc.querySelector('.page') as HTMLElement || doc.body
      const canvas = document.createElement('canvas')
      const scale = 2
      const width = Math.max(1000, node.scrollWidth + 40)
      const height = Math.max(700, node.scrollHeight + 40)
      canvas.width = width * scale; canvas.height = height * scale
      const ctx = canvas.getContext('2d')!
      ctx.scale(scale, scale)
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,width,height)
      // Render using foreignObject SVG
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml">${node.outerHTML}</div></foreignObject></svg>`
      const img = new Image()
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('Image render failed')); img.src = url })
      ctx.drawImage(img, 0, 0)
      URL.revokeObjectURL(url)
      iframe.remove()
      const a = document.createElement('a')
      a.download = `${filenameBase}.png`
      a.href = canvas.toDataURL('image/png')
      a.click()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy('') }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Reports and export">
      <div className="modal-card sched-modal" ref={ref} style={{ maxWidth: 1200, width: 'min(1200px, 96vw)', maxHeight: '92vh' }}>
        <div className="modal-head">
          <div><div className="eyebrow">Reports & Export</div><h2>Professional Timetable Reports</h2></div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16, overflow: 'hidden' }}>
          <div style={{ overflowY: 'auto', paddingRight: 4 }}>
            <div className="sched-form">
              <label className="sched-field"><span>Report type</span>
                <select className="input" value={type} onChange={e => setType(e.target.value as ReportType)}>
                  {REPORTS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
              <label className="sched-field"><span>Source version</span>
                <select className="input" value={source} onChange={e => setSource(e.target.value as 'published'|'draft')}>
                  <option value="published">Published (default)</option>
                  <option value="draft">Current draft</option>
                </select>
              </label>
              {type === 'class' && <label className="sched-field"><span>Class</span><select className="input" value={classId} onChange={e=>setClassId(e.target.value)}>{workspace.classes.filter(c=>c.status!=='inactive').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
              {type === 'teacher' && <label className="sched-field"><span>Teacher</span><select className="input" value={teacherId} onChange={e=>setTeacherId(e.target.value)}>{workspace.teachers.filter(t=>t.isActive!==false).map(t=><option key={t._id} value={t._id}>{t.fullName}</option>)}</select></label>}
              {type === 'room' && <label className="sched-field"><span>Room</span><select className="input" value={roomId} onChange={e=>setRoomId(e.target.value)}>{workspace.rooms.filter(r=>r.isActive!==false).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
              <div className="sched-field-row">
                <label className="sched-field"><span>Orientation</span><select className="input" value={orientation} onChange={e=>setOrientation(e.target.value === 'portrait' ? 'portrait' : 'landscape')}><option value="landscape">A4 Landscape</option><option value="portrait">A4 Portrait</option></select></label>
                <label className="sched-field"><span>Colors</span><select className="input" value={color ? 'color':'gray'} onChange={e=>setColor(e.target.value==='color')}><option value="color">Color</option><option value="gray">Grayscale</option></select></label>
              </div>
              <label className="sched-check"><input type="checkbox" checked={showTeacherNames} onChange={e=>setShowTeacherNames(e.target.checked)} /> Show teacher names</label>
              <label className="sched-check"><input type="checkbox" checked={showRoomNames} onChange={e=>setShowRoomNames(e.target.checked)} /> Show room names</label>
              <label className="sched-check"><input type="checkbox" checked={showSubjectCodes} onChange={e=>setShowSubjectCodes(e.target.checked)} /> Show subject codes</label>
              <label className="sched-check"><input type="checkbox" checked={showBreaks} onChange={e=>setShowBreaks(e.target.checked)} /> Show break periods</label>
              {error && <div className="banner banner-error" role="alert">{error}</div>}
              <div className="sched-panel-actions" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void loadPreview()}><Eye size={14} /> {busy==='preview'?'Loading…':'Preview'}</button>
                <button type="button" className="btn" disabled={!!busy} onClick={() => void download('pdf')}><FileText size={14} /> PDF</button>
                <button type="button" className="btn" disabled={!!busy} onClick={() => void download('xlsx')}><FileSpreadsheet size={14} /> Excel</button>
                <button type="button" className="btn" disabled={!!busy} onClick={() => void download('csv')}><Download size={14} /> CSV</button>
                <button type="button" className="btn" disabled={!!busy} onClick={() => void exportPng()}><FileImage size={14} /> PNG</button>
                <button type="button" className="btn" disabled={!!busy || !htmlPreview} onClick={printPreview}><Printer size={14} /> Print</button>
              </div>
              <div className="builder-meta" style={{ marginTop: 8 }}>
                {modelMeta?.name ? <div><strong>{modelMeta.name}</strong> · {modelMeta.source} {modelMeta.version != null ? `v${modelMeta.version}` : ''}</div> : null}
                <div>Footer on PDF: <strong>Made By : Victor Dev</strong></div>
                <div>Generated: {modelMeta?.generatedDate || '—'}</div>
              </div>
            </div>
          </div>
          <div style={{ minWidth: 0, overflow: 'hidden', border: '1px solid var(--line)', borderRadius: 12, background: '#fff' }}>
            <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)', display:'flex', justifyContent:'space-between', gap:8, alignItems:'center' }}>
              <strong>Document preview</strong>
              <span className="builder-meta">Preview reflects export content (PDF footer: Made By : Victor Dev)</span>
            </div>
            <div style={{ overflow: 'auto', maxHeight: '68vh', background: '#f8fafc' }}>
              {htmlPreview
                ? <iframe title="Report preview" style={{ width: '100%', height: '68vh', border: 0, background: 'white' }} srcDoc={htmlPreview} />
                : <div className="sched-empty">Click Preview to load the report.</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
