import type { SolveResult } from './scheduler'
import type { MonthSettings, WorkbenchState } from './model'
import type { MsgKey, Params } from './i18n'

export interface OutputRow {
  worker: string
  daysText: string
  weekend: number
  thursday: number
  total: number
}

/** Header text and the month label come from the interface language. */
export interface ExportText {
  t: (key: MsgKey, params?: Params) => string
  monthYear: string
}

export function outputRows(state: WorkbenchState, result: SolveResult): OutputRow[] {
  return result.stats.map((s) => {
    const worker = state.workers.find((w) => w.id === s.workerId)
    return {
      worker: worker?.name ?? '—',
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

function header(text: ExportText): string[] {
  return [
    text.t('export.worker'),
    text.t('export.daysWorked'),
    text.t('export.weekendDays'),
    text.t('export.thursdayDays'),
    text.t('export.totalDays'),
  ]
}

export function toCSV(state: WorkbenchState, result: SolveResult, text: ExportText): string {
  const lines = [header(text).map(csvCell).join(',')]
  for (const row of outputRows(state, result)) {
    lines.push(
      [row.worker, row.daysText, row.weekend, row.thursday, row.total].map(csvCell).join(','),
    )
  }
  lines.push('')
  lines.push(csvCell(text.t('export.footer', { month: text.monthYear, seed: state.settings.seed })))
  return lines.join('\r\n')
}

export function toTSV(state: WorkbenchState, result: SolveResult, text: ExportText): string {
  const lines = [header(text).join('\t')]
  for (const row of outputRows(state, result)) {
    lines.push([row.worker, row.daysText, row.weekend, row.thursday, row.total].join('\t'))
  }
  return lines.join('\n')
}

export function monthFileSlug(settings: MonthSettings): string {
  return `shift-workbench-${settings.year}-${String(settings.month).padStart(2, '0')}`
}

export function downloadCSV(state: WorkbenchState, result: SolveResult, text: ExportText) {
  const blob = new Blob([`\ufeff${toCSV(state, result, text)}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${monthFileSlug(state.settings)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function copyTSV(state: WorkbenchState, result: SolveResult, text: ExportText): Promise<boolean> {
  const body = toTSV(state, result, text)
  try {
    await navigator.clipboard.writeText(body)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = body
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
