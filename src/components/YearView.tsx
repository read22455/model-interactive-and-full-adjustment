import { useMemo, useState } from 'react'
import { useI18n } from '../lib/i18n'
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

export function YearView({ state, onNotify, onOpenMonth }: YearViewProps) {
  const { t, number, monthName, monthShort, plain } = useI18n()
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

  const statusLabel = (status: YearMonth['status']) =>
    status === 'run' ? t('year.statusRun') : status === 'needs-look' ? t('year.statusLook') : t('year.statusNotRun')

  const copyYear = async () => {
    const ok = await copyText(yearTSV(year, months, totals, { monthName, t }))
    onNotify(ok ? t('year.copiedYear', { year: plain(year) }) : t('year.copyBlocked'))
  }

  const copyMonth = async () => {
    const ok = await copyText(monthOutputTSV(shown, { monthName, t }))
    onNotify(
      ok
        ? t('year.copiedMonth', { month: `${monthName(shown.month)} ${plain(year)}` })
        : t('year.copyBlocked'),
    )
  }

  return (
    <section className="year-card" aria-label={t('year.aria', { year: plain(year) })} id="year-summary">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t('year.eyebrow')}</p>
          <h2 className="section-title">{t('year.title', { year: plain(year) })}</h2>
          <p className="section-sub">
            {t('year.ranOf', { run: number(runCount) })}
            {lookCount > 0
              ? ` · ${t('year.needLook', { count: lookCount })}`
              : ` · ${t('year.allHold')}`}
          </p>
        </div>
        <div className="year-actions">
          <button type="button" className="btn btn-ghost" onClick={copyYear}>
            <IconCopy size={15} /> {t('year.copyYear')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={copyMonth}>
            <IconDownload size={15} /> {t('year.copyMonth', { month: monthName(shown.month) })}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            {t('year.print')}
          </button>
        </div>
      </div>

      <div className="year-months" role="tablist" aria-label={t('year.months')}>
        {months.map((m) => (
          <button
            key={m.month}
            type="button"
            role="tab"
            aria-selected={m.month === openMonth}
            className={`year-month-chip is-${m.status} ${m.month === openMonth ? 'is-active' : ''}`}
            onClick={() => setOpenMonth(m.month)}
            title={t('year.chipTitle', {
              month: monthName(m.month),
              status: statusLabel(m.status),
              assigned: number(m.assigned),
              total: number(m.daysInMonth),
            })}
          >
            <span className="year-month-name">{monthShort(m.month).replace(/\.$/, '')}</span>
            <span className="year-month-count">{m.status === 'not-run' ? number(0) : number(m.assigned)}</span>
          </button>
        ))}
      </div>

      <div className="year-month-detail">
        <div className="year-month-head">
          <h3>
            {monthName(shown.month)} {plain(year)}
          </h3>
          <span className={`year-status is-${shown.status}`}>{statusLabel(shown.status)}</span>
          <span className="year-month-meta">
            {t('year.coveredOf', { assigned: number(shown.assigned), total: number(shown.daysInMonth) })}
            {shown.issues > 0 ? ` · ${t('year.ruleNotes', { count: shown.issues })}` : ''}
          </span>
          <button type="button" className="btn btn-ghost" onClick={() => onOpenMonth(shown.month)}>
            {t('year.openMonth', { month: monthName(shown.month) })}
          </button>
        </div>

        {shown.workers.length === 0 ? (
          <p className="year-empty">{t('year.empty')}</p>
        ) : (
          <table className="year-table">
            <thead>
              <tr>
                <th scope="col">{t('table.worker')}</th>
                <th scope="col">{t('table.daysWorked')}</th>
                <th scope="col">{t('table.weekend')}</th>
                <th scope="col">{t('table.thursday')}</th>
                <th scope="col">{t('table.other')}</th>
                <th scope="col">{t('table.total')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.workers.map((row) => (
                <tr key={row.workerId}>
                  <th scope="row">
                    <span className="year-swatch" style={{ background: row.color }} aria-hidden="true" />
                    {row.name}
                  </th>
                  <td className="year-days">{row.daysText || t('common.dash')}</td>
                  <td>{number(row.weekend)}</td>
                  <td>{number(row.thursday)}</td>
                  <td>{number(row.other)}</td>
                  <td className="year-total">{number(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="year-totals">
        <h3>
          {t('year.yearTotal', { year: plain(year) })}
          <span className="year-totals-sub"> — {t('year.fromMonths', { count: runCount })}</span>
        </h3>
        <table className="year-table">
          <thead>
            <tr>
              <th scope="col">{t('table.worker')}</th>
              <th scope="col">{t('table.shifts')}</th>
              <th scope="col">{t('table.weekend')}</th>
              <th scope="col">{t('table.thursday')}</th>
              <th scope="col">{t('table.other')}</th>
              <th scope="col">{t('table.monthsRun')}</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((row) => (
              <tr key={row.workerId}>
                <th scope="row">
                  <span className="year-swatch" style={{ background: row.color }} aria-hidden="true" />
                  {row.name}
                </th>
                <td className="year-total">{number(row.total)}</td>
                <td>{number(row.weekend)}</td>
                <td>{number(row.thursday)}</td>
                <td>{number(row.other)}</td>
                <td>{number(row.monthsRun)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="year-foot">
        <IconDice size={14} /> {t('year.foot')}
      </p>
    </section>
  )
}
