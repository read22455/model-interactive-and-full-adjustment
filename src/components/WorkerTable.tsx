import type { CSSProperties } from 'react'
import { useI18n } from '../lib/i18n'
import type { SolveResult } from '../lib/scheduler'
import type { Worker } from '../lib/model'
import { IconCheck } from './icons'

interface WorkerTableProps {
  result: SolveResult
  workers: Worker[]
  gap: number
  focusedWorker: string | null
  onFocus: (workerId: string | null) => void
}

export function WorkerTable({ result, workers, gap, focusedWorker, onFocus }: WorkerTableProps) {
  const { t, number } = useI18n()
  const ordered = workers
    .map((w) => ({ worker: w, stats: result.stats.find((s) => s.workerId === w.id) }))
    .filter((row) => row.stats !== undefined)

  return (
    <section className="table-card" aria-label={t('team.aria')}>
      <div className="section-head">
        <div>
          <h2 className="section-title">{t('team.title')}</h2>
          <p className="section-sub">{t('team.sub')}</p>
        </div>
        {focusedWorker !== null && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onFocus(null)}>
            {t('team.clear')}
          </button>
        )}
      </div>
      <div className="worker-table">
        <div className="wt-row wt-head" aria-hidden="true">
          <span>{t('table.worker')}</span>
          <span>{t('table.shifts')}</span>
          <span>{t('table.weekend')}</span>
          <span>{t('table.thu')}</span>
          <span>{t('table.wed')}</span>
          <span>{t('table.minRest')}</span>
        </div>
        {ordered.map(({ worker, stats }) => {
          if (!stats) return null
          const target = stats.targets.total
          const pct = target > 0 ? Math.min(100, Math.round((stats.total / target) * 100)) : 0
          const gapTone =
            stats.minRest === null ? 'neutral' : stats.minRest < gap ? 'bad' : 'good'
          const focused = focusedWorker === worker.id
          return (
            <div
              key={worker.id}
              className={`wt-row ${focused ? 'is-focused' : ''} ${worker.include ? '' : 'is-excluded'}`}
              style={{ '--w': worker.color } as CSSProperties}
              role="button"
              tabIndex={0}
              aria-pressed={focused}
              aria-label={t(focused ? 'team.rowAriaOff' : 'team.rowAriaOn', {
                name: worker.name,
                count: number(stats.total),
              })}
              onClick={() => onFocus(focused ? null : worker.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onFocus(focused ? null : worker.id)
                }
              }}
            >
              <span className="wt-worker">
                <span className="worker-dot" aria-hidden="true" />
                <span className="wt-name">{worker.name}</span>
                <span className="wt-tags">
                  {worker.blockedWeekend && <span className="mini-tag">{t('team.tagBlock')}</span>}
                  {worker.wantsWednesday && <span className="mini-tag">{t('team.tagWed')}</span>}
                  {!worker.include && <span className="mini-tag mini-tag-off">{t('team.tagOut')}</span>}
                </span>
              </span>
              <span className="wt-cell" data-label={t('table.shifts')}>
                <span className="wt-num">
                  {number(stats.total)}
                  <span className="wt-target"> / {number(target)}</span>
                </span>
                <span className="wt-meter" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
              </span>
              <span className="wt-cell" data-label={t('table.weekend')}>
                <span className="wt-num">
                  {number(stats.weekend)}
                  <span className="wt-target"> / {number(stats.targets.weekend)}</span>
                </span>
              </span>
              <span className="wt-cell" data-label={t('table.thu')}>
                <span className="wt-num">
                  {number(stats.thursday)}
                  <span className="wt-target"> / {number(stats.targets.thursday)}</span>
                </span>
              </span>
              <span className="wt-cell" data-label={t('table.wed')}>
                <span className={`wt-num ${worker.wantsWednesday ? (stats.wednesday === 1 ? 'ok' : 'off') : ''}`}>
                  {number(stats.wednesday)}
                  {worker.wantsWednesday && stats.wednesday === 1 && <IconCheck size={12} />}
                </span>
              </span>
              <span className="wt-cell" data-label={t('table.minRest')}>
                <span className={`wt-num tone-${gapTone}`}>
                  {stats.minRest === null ? t('common.dash') : t('table.restDaysShort', { count: number(stats.minRest) })}
                </span>
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
