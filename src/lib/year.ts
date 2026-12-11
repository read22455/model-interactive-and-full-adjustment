import { solve } from './scheduler'
import { daysInMonth, MONTH_NAMES, type WorkbenchState } from './model'
import { messages, type MsgKey, type Params } from '../locales/catalog'
import { formatMessage } from './messageFormat'

export interface YearWorkerRow {
  workerId: string
  name: string
  color: string
  days: number[]
  daysText: string
  weekend: number
  thursday: number
  other: number
  total: number
}

export interface YearMonth {
  month: number
  label: string
  /** run = solved cleanly, needs-look = something could not be placed, not-run = the month could not be solved */
  status: 'run' | 'needs-look' | 'not-run'
  workers: YearWorkerRow[]
  assigned: number
  daysInMonth: number
  issues: number
}

export function solveYearMonth(state: WorkbenchState, month: number): YearMonth {
  const settings = {
    ...state.settings,
    month,
    // holidays and pins belong to the month the workbench is showing
    holidays: month === state.settings.month ? state.settings.holidays : [],
  }
  const total = daysInMonth(settings.year, month)
  let result
  try {
    const pins = month === state.settings.month ? state.pins : []
    result = solve(settings, state.workers, pins)
  } catch {
    return {
      month,
      label: MONTH_NAMES[month - 1],
      status: 'not-run',
      workers: [],
      assigned: 0,
      daysInMonth: total,
      issues: 0,
    }
  }
  const errors = result.warnings.filter((w) => w.severity === 'error').length
  const workers: YearWorkerRow[] = result.stats.map((stat) => {
    const worker = state.workers.find((w) => w.id === stat.workerId)
    return {
      workerId: stat.workerId,
      name: worker?.name ?? 'Unknown',
      color: worker?.color ?? '#94a3b8',
      days: stat.days,
      daysText: stat.days.map((d) => String(d).padStart(2, '0')).join(' - '),
      weekend: stat.weekend,
      thursday: stat.thursday,
      other: stat.other,
      total: stat.total,
    }
  })
  return {
    month,
    label: MONTH_NAMES[month - 1],
    status: errors > 0 || result.coverage.assigned < total ? 'needs-look' : 'run',
    workers,
    assigned: result.coverage.assigned,
    daysInMonth: total,
    issues: result.warnings.filter((w) => w.severity !== 'info').length,
  }
}

export interface YearWorkerTotal extends Omit<YearWorkerRow, 'days' | 'daysText'> {
  monthsRun: number
}

/** Year totals per worker, added from the months that have actually been solved. */
export function yearTotals(months: YearMonth[], workerOrder: { id: string; name: string; color: string }[]): YearWorkerTotal[] {
  const byId = new Map<string, YearWorkerTotal>()
  for (const w of workerOrder) {
    byId.set(w.id, {
      workerId: w.id,
      name: w.name,
      color: w.color,
      weekend: 0,
      thursday: 0,
      other: 0,
      total: 0,
      monthsRun: 0,
    })
  }
  for (const month of months) {
    for (const row of month.workers) {
      const total = byId.get(row.workerId)
      if (!total) continue
      total.weekend += row.weekend
      total.thursday += row.thursday
      total.other += row.other
      total.total += row.total
      total.monthsRun += 1
    }
  }
  return [...byId.values()]
}

function tsvLine(cells: (string | number)[]): string {
  return cells.map((c) => String(c).replace(/\t/g, ' ')).join('\t')
}

/** The text a copy action needs, handed in so exports follow the interface language. */
export interface CopyText {
  monthName: (month: number) => string
  t: (key: MsgKey, params?: Params) => string
}

/** English fallback for headless callers (the stress suite); the UI always passes its locale. */
const EN_COPY: CopyText = {
  monthName: (month: number) =>
    new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2000, month - 1, 1)),
    ),
  t: (key: MsgKey, params: Params = {}) => formatMessage(messages.en[key], params, 'en-GB'),
}

/** The month laid out exactly like the workbook's Output sheet. */
export function monthOutputTSV(month: YearMonth, copy: CopyText = EN_COPY): string {
  const lines = [
    tsvLine([
      copy.t('export.worker'),
      copy.t('export.daysWorked'),
      copy.t('export.weekendDays'),
      copy.t('export.thursdayDays'),
      copy.t('export.totalDays'),
    ]),
  ]
  for (const row of month.workers) {
    lines.push(tsvLine([row.name, row.daysText, row.weekend, row.thursday, row.total]))
  }
  return lines.join('\n')
}

/** The whole year laid out like the workbook's Year Summary: every month, then the year total. */
export function yearTSV(
  year: number,
  months: YearMonth[],
  totals: YearWorkerTotal[],
  copy: CopyText = EN_COPY,
): string {
  const lines = [tsvLine([copy.t('export.yearTitle', { year })]), '']
  lines.push(
    tsvLine([
      copy.t('export.month'),
      copy.t('export.worker'),
      copy.t('export.daysWorked'),
      copy.t('export.weekend'),
      copy.t('export.thursday'),
      copy.t('export.other'),
      copy.t('export.total'),
    ]),
  )
  for (const month of months) {
    for (const row of month.workers) {
      lines.push(
        tsvLine([
          `${copy.monthName(month.month)} ${year}`,
          row.name,
          row.daysText,
          row.weekend,
          row.thursday,
          row.other,
          row.total,
        ]),
      )
    }
  }
  lines.push('')
  lines.push(
    tsvLine([
      copy.t('export.summary', { year }),
      copy.t('export.worker'),
      copy.t('export.daysWorked'),
      copy.t('export.weekend'),
      copy.t('export.thursday'),
      copy.t('export.other'),
      copy.t('export.total'),
    ]),
  )
  for (const total of totals) {
    lines.push(
      tsvLine([
        '',
        total.name,
        copy.t('export.daysCount', { count: total.total }),
        total.weekend,
        total.thursday,
        total.other,
        total.total,
      ]),
    )
  }
  return lines.join('\n')
}

export async function copyText(text: string): Promise<boolean> {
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
