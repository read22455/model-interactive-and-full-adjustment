import { useMemo, useState } from 'react'
import type { WorkbenchState } from '../lib/model'
import {
  copyText,
  monthOutputTSV,
  solveYearMonth,
  yearTotals,
  yearTSV,
  type YearMonth,
} from '../lib/year'
import { IconCopy, IconDice, IconDownload } from './icons'

interface YearViewProps {
  state: WorkbenchState
  onNotify: (message: string) => void
  onOpenMonth: (month: number) => void
}

const STATUS_LABEL: Record<YearMonth['status'], string> = {
  run: 'run',
  'needs-look': 'needs a look',
  'not-run': 'not run',
}

export function YearView({ state, onNotify, onOpenMonth }: YearViewProps) {
  const year = state.settings.year
  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => solveYearMonth(state, i + 1)),
    [state],
  )
  const totals = useMemo(
    () =>
      yearTotals(
        months,
        state.workers.filter((w) => w.include).map((w) => ({ id: w.id, name: w.name, color: w.color })),
      ),
    [months, state.workers],
  )
  const [openMonth, setOpenMonth] = useState<number>(state.settings.month)
  const runCount = months.filter((m) => m.status !== 'not-run').length
  const lookCount = months.filter((m) => m.status === 'needs-look').length
  const shown = months[openMonth - 1]

  const copyYear = async () => {
    const ok = await copyText(yearTSV(year, months, totals))
    onNotify(ok ? `Copied all of ${year} for Excel.` : 'Copy blocked by the browser — use Download instead.')
  }

  const copyMonth = async () => {
    const ok = await copyText(monthOutputTSV(shown))
    onNotify(ok ? `Copied ${shown.label} ${year} in Output-sheet shape.` : 'Copy blocked by the browser.')
  }

  return (
    <section className="year-card" aria-label={`${year} year summary`} id="year-summary">
      <div className="section-head">
        <div>
          <p className="eyebrow">Year summary</p>
          <h2 className="section-title">{year} at a glance</h2>
          <p className="section-sub">
            {runCount} of 12 months run
            {lookCount > 0 ? ` · ${lookCount} need a look` : ' · every month holds every rule'}
          </p>
        </div>
        <div className="year-actions">
          <button type="button" className="btn btn-ghost" onClick={copyYear}>
            <IconCopy size={15} /> Copy year
          </button>
          <button type="button" className="btn btn-ghost" onClick={copyMonth}>
            <IconDownload size={15} /> Copy {shown.label}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>

      <div className="year-months" role="tablist" aria-label="Months">
        {months.map((m) => (
          <button
            key={m.month}
            type="button"
            role="tab"
            aria-selected={m.month === openMonth}
            className={`year-month-chip is-${m.status} ${m.month === openMonth ? 'is-active' : ''}`}
            onClick={() => setOpenMonth(m.month)}
            title={`${m.label}: ${STATUS_LABEL[m.status]}, ${m.assigned} of ${m.daysInMonth} days covered`}
          >
            <span className="year-month-name">{m.label.slice(0, 3)}</span>
            <span className="year-month-count">{m.status === 'not-run' ? '0' : m.assigned}</span>
          </button>
        ))}
      </div>

      <div className="year-month-detail">
        <div className="year-month-head">
          <h3>
            {shown.label} {year}
          </h3>
          <span className={`year-status is-${shown.status}`}>{STATUS_LABEL[shown.status]}</span>
          <span className="year-month-meta">
            {shown.assigned} of {shown.daysInMonth} days covered
            {shown.issues > 0 ? ` · ${shown.issues} rule note${shown.issues === 1 ? '' : 's'}` : ''}
          </span>
          <button type="button" className="btn btn-ghost" onClick={() => onOpenMonth(shown.month)}>
            Open {shown.label}
          </button>
        </div>

        {shown.workers.length === 0 ? (
          <p className="year-empty">This month has not been run: the roster could not be solved.</p>
        ) : (
          <table className="year-table">
            <thead>
              <tr>
                <th scope="col">Worker</th>
                <th scope="col">Days worked</th>
                <th scope="col">Weekend</th>
                <th scope="col">Thursday</th>
                <th scope="col">Other</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {shown.workers.map((row) => (
                <tr key={row.workerId}>
                  <th scope="row">
                    <span className="year-swatch" style={{ background: row.color }} aria-hidden="true" />
                    {row.name}
                  </th>
                  <td className="year-days">{row.daysText || '—'}</td>
                  <td>{row.weekend}</td>
                  <td>{row.thursday}</td>
                  <td>{row.other}</td>
                  <td className="year-total">{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="year-totals">
        <h3>
          Year total {year}
          <span className="year-totals-sub">
            {' '}
            — from {runCount} of 12 months
          </span>
        </h3>
        <table className="year-table">
          <thead>
            <tr>
              <th scope="col">Worker</th>
              <th scope="col">Shifts</th>
              <th scope="col">Weekend</th>
              <th scope="col">Thursday</th>
              <th scope="col">Other</th>
              <th scope="col">Months run</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((row) => (
              <tr key={row.workerId}>
                <th scope="row">
                  <span className="year-swatch" style={{ background: row.color }} aria-hidden="true" />
                  {row.name}
                </th>
                <td className="year-total">{row.total}</td>
                <td>{row.weekend}</td>
                <td>{row.thursday}</td>
                <td>{row.other}</td>
                <td>{row.monthsRun}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="year-foot">
        <IconDice size={14} /> Copy year pastes straight into Excel as the Year Summary: every month, then the
        year total.
      </p>
    </section>
  )
}
