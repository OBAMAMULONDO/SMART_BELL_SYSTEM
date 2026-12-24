import * as XLSX from 'xlsx'
import type { DayOverride, DefaultPeriod, Schedule } from './api'

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const HOURS = /^([01]\d|2[0-3]):([0-5]\d)$/

export function resolveDay(day: number, s: Schedule) {
  return s.defaultPeriods.map((p) => {
    const o = s.dayOverrides.find((x) => x.dayOfWeek === day && x.periodNumber === p.periodNumber)
    if (!o) return { ...p, overridden: false }
    return {
      ...p,
      startTime: o.customStart || p.startTime,
      endTime: o.customEnd || p.endTime,
      enabled: !o.isMuted,
      overridden: true,
    }
  })
}

export function parseLantivExcel(file: File): Promise<Schedule> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read file'))
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const times: string[] = []
        for (const name of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[name], { header: 1 })
          for (const row of rows) {
            for (const cell of row) {
              if (cell == null) continue
              const str = String(cell).trim()
              if (HOURS.test(str)) times.push(str)
              else if (typeof cell === 'number' && cell > 0 && cell < 1) {
                const total = Math.round(cell * 24 * 60)
                times.push(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`)
              }
            }
          }
        }
        const unique = [...new Set(times)].sort()
        if (unique.length < 2) throw new Error('No valid HH:MM times found in Excel file')
        const defaults: DefaultPeriod[] = Array.from({ length: 10 }, (_, i) => ({
          periodNumber: i + 1,
          label: `Chamber ${i + 1}`,
          startTime: unique[i * 2] || unique[unique.length - 1],
          endTime: unique[i * 2 + 1] || unique[unique.length - 1],
          ringStart: true,
          ringEnd: true,
          enabled: true,
        }))
        const dayOverrides: DayOverride[] = []
        resolve({ defaultPeriods: defaults, dayOverrides })
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Excel parse failed'))
      }
    }
    reader.readAsArrayBuffer(file)
  })
}
