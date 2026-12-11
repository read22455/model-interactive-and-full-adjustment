import { useI18n } from '../lib/i18n'
import type { SolveResult, Warning } from '../lib/scheduler'
import type { Worker } from '../lib/model'
import { IconCheck, IconLink, IconWarning } from './icons'

interface WarningsPanelProps {
  warnings: Warning[]
  result: SolveResult
  workers: Worker[]
  onJump: (day: number) => void
}

const SEVERITY_KEY: Record<Warning['severity'], 'severity.blocking' | 'severity.note' | 'severity.info'> = {
  error: 'severity.blocking',
  warn: 'severity.note',
  info: 'severity.info',
}

export function WarningsPanel({ warnings, result, workers, onJump }: WarningsPanelProps) {
  const { t, number, weekdayShort } = useI18n()
  const errors = warnings.filter((w) => w.severity === 'error')
  const notes = warnings.filter((w) => w.severity !== 'error')
  const sorted = [...errors, ...notes]
  const blockRows = result.blocks

  return (
    <section className="checks-card" id="rule-checks" aria-label={t('checks.aria')}>
      <div className="section-head">
        <div>
          <h2 className="section-title">{t('checks.title')}</h2>
          <p className="section-sub">{t('checks.sub')}</p>
        </div>
        <span className={`checks-badge ${errors.length > 0 ? 'is-bad' : sorted.length > 0 ? 'is-warn' : 'is-good'}`}>
          {sorted.length === 0 ? t('checks.allClear') : t('checks.open', { count: sorted.length })}
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="checks-empty">
          <span className="checks-empty-icon" aria-hidden="true">
            <IconCheck size={18} />
          </span>
          <div>
            <p className="checks-empty-title">{t('checks.emptyTitle')}</p>
            <p className="section-sub">{t('checks.emptySub')}</p>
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
                  <p className="check-message">{t(w.key, w.params)}</p>
                  <p className="check-remedy">
                    <span className="check-remedy-label">{t('checks.fix')}</span> {t(w.remedyKey)}
                  </p>
                  <p className="check-meta">
                    <span className={`sev-label sev-${w.severity}`}>{t(SEVERITY_KEY[w.severity])}</span>
                    {worker && <span className="check-worker">{worker.name}</span>}
                    {w.day !== undefined && (
                      <button type="button" className="link-btn" onClick={() => onJump(w.day ?? 1)}>
                        {t('checks.jumpDay', { day: number(w.day) })}{' '}
                        <span className="dir-arrow" aria-hidden="true">
                          →
                        </span>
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
          <IconLink size={13} /> {t('checks.blocks')}
        </h3>
        {blockRows.length === 0 ? (
          <p className="section-sub">{t('checks.noBlocks')}</p>
        ) : (
          <ul>
            {blockRows.map((b) => {
              const worker = workers.find((w) => w.id === b.workerId)
              return (
                <li key={`${b.workerId}-${b.thursday}`} className={b.complete ? 'is-complete' : 'is-partial'}>
                  <span className="block-dot" aria-hidden="true" />
                  <span className="block-name">{worker?.name ?? t('checks.worker')}</span>
                  <span className="block-days">
                    {t('checks.blockDays', {
                      thu: number(b.thursday),
                      sat: b.saturday === null ? t('checks.missing') : number(b.saturday),
                      wed: b.wednesday === null ? t('checks.missing') : number(b.wednesday),
                    })}
                    <span className="sr-only">
                      {' · '}
                      {weekdayShort(6)} {weekdayShort(3)}
                    </span>
                  </span>
                  <span className="block-state">
                    {b.complete ? t('checks.complete') : t('checks.partial')}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
