import type { SolveResult, Warning } from '../lib/scheduler'
import type { Worker } from '../lib/model'
import { IconCheck, IconLink, IconWarning } from './icons'

interface WarningsPanelProps {
  warnings: Warning[]
  result: SolveResult
  workers: Worker[]
  onJump: (day: number) => void
}

const SEVERITY_LABEL: Record<Warning['severity'], string> = {
  error: 'Blocking',
  warn: 'Note',
  info: 'Info',
}

export function WarningsPanel({ warnings, result, workers, onJump }: WarningsPanelProps) {
  const errors = warnings.filter((w) => w.severity === 'error')
  const notes = warnings.filter((w) => w.severity !== 'error')
  const sorted = [...errors, ...notes]
  const blockRows = result.blocks

  return (
    <section className="checks-card" id="rule-checks" aria-label="Rule checks">
      <div className="section-head">
        <div>
          <h2 className="section-title">Rule checks</h2>
          <p className="section-sub">Every rule the roster could not satisfy, named plainly.</p>
        </div>
        <span className={`checks-badge ${errors.length > 0 ? 'is-bad' : sorted.length > 0 ? 'is-warn' : 'is-good'}`}>
          {sorted.length === 0 ? 'All clear' : `${sorted.length} open`}
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="checks-empty">
          <span className="checks-empty-icon" aria-hidden="true">
            <IconCheck size={18} />
          </span>
          <div>
            <p className="checks-empty-title">Coverage, gap, fairness and quotas all hold.</p>
            <p className="section-sub">Reroll the seed or edit a parameter to test the model again.</p>
          </div>
        </div>
      ) : (
        <ul className="checks-list">
          {sorted.map((w, i) => {
            const worker = w.workerId ? workers.find((x) => x.id === w.workerId) : null
            return (
              <li key={`${w.code}-${w.day ?? ''}-${w.workerId ?? ''}-${i}`} className={`check-item sev-${w.severity}`}>
                <span className="check-icon" aria-hidden="true">
                  {w.severity === 'error' ? <IconWarning size={15} /> : <span className="check-dot" />}
                </span>
                <div className="check-body">
                  <p className="check-message">{w.message}</p>
                  {w.remedy && (
                    <p className="check-remedy">
                      <span className="check-remedy-label">Fix:</span> {w.remedy}
                    </p>
                  )}
                  <p className="check-meta">
                    <span className={`sev-label sev-${w.severity}`}>{SEVERITY_LABEL[w.severity]}</span>
                    {worker && <span className="check-worker">{worker.name}</span>}
                    {w.day !== undefined && (
                      <button type="button" className="link-btn" onClick={() => onJump(w.day ?? 1)}>
                        Day {w.day} <span aria-hidden="true">→</span>
                      </button>
                    )}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <div className="block-list">
        <h3 className="dock-section-title">
          <IconLink size={13} /> Blocked weekends
        </h3>
        {blockRows.length === 0 ? (
          <p className="section-sub">No worker takes blocked weekends this month.</p>
        ) : (
          <ul>
            {blockRows.map((b) => {
              const worker = workers.find((w) => w.id === b.workerId)
              return (
                <li key={`${b.workerId}-${b.thursday}`} className={b.complete ? 'is-complete' : 'is-partial'}>
                  <span className="block-dot" aria-hidden="true" />
                  <span className="block-name">{worker?.name ?? 'Worker'}</span>
                  <span className="block-days">
                    Thu {b.thursday}
                    {b.saturday !== null ? ` · Sat ${b.saturday}` : ' · Sat missing'}
                    {b.wednesday !== null ? ` · Wed ${b.wednesday}` : ' · Wed missing'}
                  </span>
                  <span className="block-state">{b.complete ? 'complete' : 'partial'}</span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
