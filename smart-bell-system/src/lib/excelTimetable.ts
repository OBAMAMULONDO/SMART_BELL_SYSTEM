import * as XLSX from 'xlsx'
import type { BreakItem, ClassItem, DayItem, Occurrence, PeriodItem, Qualification, RoomItem, Subject, Teacher } from './scheduling'

export interface TimetableImportPayload {
  name: string
  academicPeriod: string
  mode: string
  startTime: string
  endTime: string
  autoCalculate: boolean
  days: DayItem[]
  periods: PeriodItem[]
  breaks: BreakItem[]
  classes: ClassItem[]
  rooms: RoomItem[]
  subjects: Subject[]
  teachers: Teacher[]
  qualifications: Qualification[]
  occurrences: Occurrence[]
  warnings: string[]
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/
const RANGE = /(?:^|\s)(\d{1,2}:\d{2})\s*[-–—to]+\s*(\d{1,2}:\d{2})(?:\s|$)/i
const DAY_WORDS: Record<string, number> = {
  mon: 1, monday: 1, lundi: 1, lun: 1,
  tue: 2, tues: 2, tuesday: 2, mardi: 2, mar: 2,
  wed: 3, wednesday: 3, mercredi: 3, mer: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, jeudi: 4, jeu: 4,
  fri: 5, friday: 5, vendredi: 5, ven: 5,
  sat: 6, saturday: 6, samedi: 6, sam: 6,
  sun: 7, sunday: 7, dimanche: 7, dim: 7,
}

function text(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'number' && value > 0 && value < 1) {
    const total = Math.round(value * 24 * 60)
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }
  return String(value).replace(/\s+/g, ' ').trim()
}

function normalizeTime(value: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}

function rangeFrom(label: string): { startTime: string; endTime: string; name: string } {
  const m = RANGE.exec(label)
  if (m) return { startTime: normalizeTime(m[1]), endTime: normalizeTime(m[2]), name: label.replace(m[0], ' ').replace(/[|•\-–—]+/g, ' ').trim() }
  const t = label.match(TIME)
  return { startTime: t ? t[0] : '', endTime: '', name: label }
}

function dayNumber(value: string): number {
  const key = value.toLowerCase().replace(/[^a-z]/g, '')
  return DAY_WORDS[key] || 0
}

function slug(prefix: string, label: string): string {
  return `${prefix}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'}`
}

function parseCell(cell: string): { subject: string; teacher: string; room: string } {
  const parts = cell.split(/\s*[/|;]\s*|\s+-\s+|\s*[()[\]]\s*/).map((p) => p.trim()).filter(Boolean)
  const subject = parts[0] || cell
  let teacher = ''
  let room = ''
  for (const part of parts.slice(1)) {
    if (/^(r\d+|room\b|lab\b|salle\b|classroom\b)/i.test(part)) room = part
    else if (!teacher && /[a-z]{2,}/i.test(part)) teacher = part
    else if (!room) room = part
  }
  return { subject, teacher, room }
}

export function parseTimetableExcel(file: File, options: { name?: string; className?: string; academicPeriod?: string } = {}): Promise<TimetableImportPayload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read Excel file'))
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const warnings: string[] = []
        const days: DayItem[] = []
        const periods: PeriodItem[] = []
        const breaks: BreakItem[] = []
        const classes: ClassItem[] = []
        const rooms: RoomItem[] = []
        const subjects: Subject[] = []
        const teachers: Teacher[] = []
        const qualifications: Qualification[] = []
        const occurrences: Occurrence[] = []
        const classMap = new Map<string, string>()
        const roomMap = new Map<string, string>()
        const subjectMap = new Map<string, string>()
        const teacherMap = new Map<string, string>()
        const qualSet = new Set<string>()

        const ensureDay = (num: number): string => {
          const id = `day-${num}`
          if (!days.some((d) => d.id === id)) days.push({ id, dayOfWeek: num, label: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][num - 1], enabled: true })
          return id
        }
        const ensureClass = (name: string): string => {
          const key = name.trim()
          if (!key) return ''
          let id = classMap.get(key.toLowerCase())
          if (!id) {
            id = slug('cls', key)
            classMap.set(key.toLowerCase(), id)
            classes.push({ id, name: key, code: '', curriculumId: null, status: 'active' })
          }
          return id
        }
        const ensureRoom = (name: string): string => {
          const key = name.trim()
          if (!key) return ''
          let id = roomMap.get(key.toLowerCase())
          if (!id) {
            id = slug('room', key)
            roomMap.set(key.toLowerCase(), id)
            rooms.push({ id, name: key, capacity: null, type: '', isActive: true })
          }
          return id
        }
        const ensureSubject = (name: string): string => {
          const key = name.trim()
          if (!key) return ''
          let id = subjectMap.get(key.toLowerCase())
          if (!id) {
            id = slug('subj', key)
            subjectMap.set(key.toLowerCase(), id)
            subjects.push({ _id: id, name: key, code: '', abbreviation: '', description: '', curriculumId: null, category: '', educationLevel: '', color: '#059669', isActive: true, metadata: {} })
          }
          return id
        }
        const ensureTeacher = (name: string): string => {
          const key = name.trim()
          if (!key) return ''
          let id = teacherMap.get(key.toLowerCase())
          if (!id) {
            id = slug('tchr', key)
            teacherMap.set(key.toLowerCase(), id)
            teachers.push({ _id: id, fullName: key, code: '', email: '', availability: { unavailableDays: [], unavailableSlots: [], preferredSlots: [], maxPerDay: null, maxPerWeek: null, minPerDay: null }, isActive: true })
          }
          return id
        }
        const addQualification = (teacherId: string, subjectId: string) => {
          if (!teacherId || !subjectId) return
          const key = `${teacherId}:${subjectId}`
          if (!qualSet.has(key)) {
            qualSet.add(key)
            qualifications.push({ _id: slug('qual', key), teacherId, subjectId, qualificationLevel: '', status: 'active', notes: '' })
          }
        }

        let sheetName = wb.SheetNames[0]
        for (const name of wb.SheetNames) {
          const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: '' })
          const flatHeader = grid.find((row) => row.some((c) => /^(day|jour)$/i.test(text(c))) && row.some((c) => /^(start|starttime|heure|debut)$/i.test(text(c))))
          if (flatHeader) { sheetName = name; break }
          const dayHeader = grid.find((row) => row.filter((c) => dayNumber(text(c)) > 0).length >= 2)
          if (dayHeader) { sheetName = name; break }
          warnings.push(`Sheet "${name}" has no recognizable day columns and was skipped`)
        }
        const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, defval: '' })
        const flatHeaderIdx = rows.findIndex((row) => row.some((c) => /^(day|jour)$/i.test(text(c))) && row.some((c) => /^(start|starttime|heure|debut)$/i.test(text(c))))
        const dayHeaderIdx = rows.findIndex((row) => row.filter((c) => dayNumber(text(c)) > 0).length >= 2)

        if (flatHeaderIdx >= 0) {
          const headers = rows[flatHeaderIdx].map((c) => text(c).toLowerCase())
          const idx = (...names: string[]) => headers.findIndex((h) => names.some((n) => h === n || h.includes(n)))
          const dIdx = idx('day', 'jour'), sIdx = idx('starttime', 'start', 'debut', 'heure'), eIdx = idx('endtime', 'end', 'fin')
          const cIdx = idx('class', 'classe'), subIdx = idx('subject', 'matiere', 'course'), tIdx = idx('teacher', 'prof', 'enseignant'), rIdx = idx('room', 'salle')
          const periodByTime = new Map<string, string>()
          let periodCount = 0
          for (const row of rows.slice(flatHeaderIdx + 1)) {
            const dayNum = dayNumber(text(row[dIdx])) || (Number(text(row[dIdx])) >= 1 && Number(text(row[dIdx])) <= 7 ? Number(text(row[dIdx])) : 0)
            const startTime = normalizeTime(text(row[sIdx]))
            const endTime = normalizeTime(text(row[eIdx]))
            if (!dayNum || !TIME.test(startTime) || !TIME.test(endTime)) continue
            const dayId = ensureDay(dayNum)
            const key = `${startTime}-${endTime}`
            let periodId = periodByTime.get(key)
            if (!periodId) {
              periodCount += 1
              periodId = `p${periodCount}`
              periodByTime.set(key, periodId)
              periods.push({ id: periodId, name: `Period ${periodCount}`, startTime, endTime, durationMinutes: 0, enabled: true, order: periodCount - 1 })
            }
            const classId = ensureClass(cIdx >= 0 ? text(row[cIdx]) : (options.className || ''))
            const parsed = parseCell(subIdx >= 0 ? text(row[subIdx]) : '')
            const subjectId = ensureSubject(parsed.subject)
            const teacherId = ensureTeacher(tIdx >= 0 ? text(row[tIdx]) || parsed.teacher : parsed.teacher)
            const roomId = ensureRoom(rIdx >= 0 ? text(row[rIdx]) || parsed.room : parsed.room)
            addQualification(teacherId, subjectId)
            occurrences.push({
              id: `occ-${occurrences.length + 1}`, activityId: '', classId, subjectId, teacherId, roomId,
              dayId, startPeriodId: periodId, duration: 1, startTime, endTime, overrides: {},
            })
          }
        } else if (dayHeaderIdx >= 0) {
          const header = rows[dayHeaderIdx]
          const dayCols = header.map((cell, i) => ({ i, num: dayNumber(text(cell)) })).filter((c) => c.num > 0)
          const labelCol = header.findIndex((c, i) => !dayCols.some((d) => d.i === i) && text(c) !== '')
          for (const col of dayCols) ensureDay(col.num)
          const fallbackClass = ensureClass(options.className || text(sheetName))
          let periodCount = 0
          for (const row of rows.slice(dayHeaderIdx + 1)) {
            const label = text(row[labelCol >= 0 ? labelCol : 0])
            if (!label) continue
            const range = rangeFrom(label)
            if (/break|pause|recreation|recess|lunch|dejeuner/i.test(label)) {
              if (range.startTime && range.endTime) {
                breaks.push({ id: `brk-${breaks.length + 1}`, title: range.name || 'Break', afterPeriodId: periods.length ? periods[periods.length - 1].id : null, startTime: range.startTime, endTime: range.endTime, durationMinutes: 0, autoAdjust: false })
              } else warnings.push(`Break "${label}" has no explicit time range and was skipped`)
              continue
            }
            if (!range.startTime || !range.endTime) {
              warnings.push(`Row "${label}" has no explicit HH:MM time range and was skipped`)
              continue
            }
            periodCount += 1
            const periodId = `p${periodCount}`
            periods.push({ id: periodId, name: range.name || `Period ${periodCount}`, startTime: range.startTime, endTime: range.endTime, durationMinutes: 0, enabled: true, order: periodCount - 1 })
            for (const col of dayCols) {
              const cell = text(row[col.i])
              if (!cell) continue
              const parsed = parseCell(cell)
              const subjectId = ensureSubject(parsed.subject)
              const teacherId = ensureTeacher(parsed.teacher)
              const roomId = ensureRoom(parsed.room)
              addQualification(teacherId, subjectId)
              occurrences.push({
                id: `occ-${occurrences.length + 1}`, activityId: '', classId: fallbackClass, subjectId, teacherId, roomId,
                dayId: `day-${col.num}`, startPeriodId: periodId, duration: 1, startTime: range.startTime, endTime: range.endTime, overrides: {},
              })
            }
          }
        } else {
          throw new Error('Could not find day columns or a flat Day/StartTime table in the workbook')
        }

        if (!periods.length || !occurrences.length) throw new Error('No scheduled periods or activities were found in the Excel workbook')
        resolve({
          name: options.name || file.name.replace(/\.[^.]+$/, ''),
          academicPeriod: options.academicPeriod || '',
          mode: 'regular',
          startTime: periods[0].startTime,
          endTime: periods[periods.length - 1].endTime,
          autoCalculate: false,
          days, periods, breaks, classes, rooms, subjects, teachers, qualifications, occurrences, warnings,
        })
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Excel import failed'))
      }
    }
    reader.readAsArrayBuffer(file)
  })
}
