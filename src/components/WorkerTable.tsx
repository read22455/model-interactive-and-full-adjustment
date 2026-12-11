import type { CSSProperties } from 'react'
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
  const ordered = workers
    .map((w) => ({ worker: w, stats: result.stats.find((s) => s.workerId === w.id) }))
    .filter((row) => row.stats !== undefined)

  return (
    <section className="table-card" aria-label="Worker totals">
      <div className="section-head">
        <div>
          <h2 className="section-title">Worker totals</h2>
          <p className="section-sub">Click a row to highlight that worker on the roster.</p>
        </div>
        {focusedWorker !== null && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onFocus(null)}>
            Clear highlight
          </button>
        )}
      </div>
      <div className="worker-table">
        <div className="wt-row wt-head" aria-hidden="true">
          <span>Worker</span>
          <span>Shifts</span>
          <span>Weekend</span>
          <span>Thu</span>
          <span>Wed</span>
          <span>Min rest</span>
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
              aria-label={`${worker.name}: ${stats.total} shifts. ${focused ? 'Clear highlight' : 'Highlight on roster'}`}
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
                  {worker.blockedWeekend && <span className="mini-tag">block</span>}
                  {worker.wantsWednesday && <span className="mini-tag">wed</span>}
                  {!worker.include && <span className="mini-tag mini-tag-off">out</span>}
                </span>
              </span>
              <span className="wt-cell" data-label="Shifts">
                <span className="wt-num">
                  {stats.total}
                  <span className="wt-target"> / {target}</span>
                </span>
                <span className="wt-meter" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
              </span>
              <span className="wt-cell" data-label="Weekend">
                <span className="wt-num">
                  {stats.weekend}
                  <span className="wt-target"> / {stats.targets.weekend}</span>
                </span>
              </span>
              <span className="wt-cell" data-label="Thu">
                <span className="wt-num">
                  {stats.thursday}
                  <span className="wt-target"> / {stats.targets.thursday}</span>
                </span>
              </span>
              <span className="wt-cell" data-label="Wed">
                <span className={`wt-num ${worker.wantsWednesday ? (stats.wednesday === 1 ? 'ok' : 'off') : ''}`}>
                  {stats.wednesday}
                  {worker.wantsWednesday && stats.wednesday === 1 && <IconCheck size={12} />}
                </span>
              </span>
              <span className="wt-cell" data-label="Min rest">
                <span className={`wt-num tone-${gapTone}`}>
                  {stats.minRest === null ? '—' : `${stats.minRest}d`}
                </span>
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
