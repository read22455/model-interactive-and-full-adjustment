import type { SolveResult } from './scheduler'
import type { MonthSettings, WorkbenchState } from './model'
import { MONTH_NAMES } from './model'

export interface OutputRow {
  worker: string
  daysText: string
  weekend: number
  thursday: number
  total: number
}

export function outputRows(state: WorkbenchState, result: SolveResult): OutputRow[] {
  return result.stats.map((s) => {
    const worker = state.workers.find((w) => w.id === s.workerId)
    return {
      worker: worker?.name ?? 'Unknown',
      daysText: s.days.map((d) => String(d).padStart(2, '0')).join(' - '),
      weekend: s.weekend,
      thursday: s.thursday,
      total: s.total,
    }
  })
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCSV(state: WorkbenchState, result: SolveResult): string {
  const header = ['Worker', 'Days Worked', 'Weekend Days', 'Thursday Days', 'Total Days']
  const lines = [header.join(',')]
  for (const row of outputRows(state, result)) {
    lines.push(
      [row.worker, row.daysText, row.weekend, row.thursday, row.total].map(csvCell).join(','),
    )
  }
  const label = `${MONTH_NAMES[state.settings.month - 1]} ${state.settings.year}`
  lines.push('')
  lines.push(csvCell(`Shift Workbench - ${label} - seed ${state.settings.seed}`))
  return lines.join('\r\n')
}

export function toTSV(state: WorkbenchState, result: SolveResult): string {
  const header = ['Worker', 'Days Worked', 'Weekend Days', 'Thursday Days', 'Total Days']
  const lines = [header.join('\t')]
  for (const row of outputRows(state, result)) {
    lines.push([row.worker, row.daysText, row.weekend, row.thursday, row.total].join('\t'))
  }
  return lines.join('\n')
}

export function monthFileSlug(settings: MonthSettings): string {
  return `shift-workbench-${settings.year}-${String(settings.month).padStart(2, '0')}`
}

export function downloadCSV(state: WorkbenchState, result: SolveResult) {
  const blob = new Blob([`\ufeff${toCSV(state, result)}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${monthFileSlug(state.settings)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function copyTSV(state: WorkbenchState, result: SolveResult): Promise<boolean> {
  const text = toTSV(state, result)
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
