import { useI18n } from '../lib/i18n'
import type { SolveResult } from '../lib/scheduler'
import type { MonthSettings } from '../lib/model'

interface MetricsStripProps {
  result: SolveResult
  gap: MonthSettings['gap']
  onJumpToChecks: () => void
}

export function MetricsStrip({ result, gap, onJumpToChecks }: MetricsStripProps) {
  const { t, number } = useI18n()
  const { coverage, spread, stats, warnings } = result
  const pct = coverage.total > 0 ? Math.round((coverage.assigned / coverage.total) * 100) : 0
  const openDays = coverage.total - coverage.assigned
  const errors = warnings.filter((w) => w.severity === 'error').length
  const notes = warnings.filter((w) => w.severity !== 'error').length
  const closest = stats.reduce<number | null>((min, s) => {
    if (s.minRest === null) return min
    return min === null ? s.minRest : Math.min(min, s.minRest)
  }, null)
  const gapBroken = closest !== null && closest < gap
  const spreadTone = spread.total <= 1 && spread.weekend <= 1 && spread.thursday <= 1 ? 'good' : 'warn'

  return (
    <div className="metrics" aria-label={t('metrics.aria')}>
      <div className="metric">
        <span className="metric-label">{t('metrics.coverage')}</span>
        <span className="metric-value">
          {number(coverage.assigned)}
          <span className="metric-value-sub"> / {t('metrics.days', { count: coverage.total })}</span>
        </span>
        <div className="meter" aria-hidden="true">
          <div className="meter-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="metric-foot">
          {openDays === 0
            ? t('metrics.coveredAll')
            : t('metrics.openDays', { count: openDays })}
        </span>
      </div>

      <div className="metric">
        <span className="metric-label">{t('metrics.fairness')}</span>
        <span className={`metric-value tone-${spreadTone}`}>
          ±{number(spread.total)}
          <span className="metric-value-sub"> {t('metrics.spread', { count: spread.total })}</span>
        </span>
        <div className="spread-row">
          <span className="spread-pill">{t('metrics.weekendSpread', { count: spread.weekend })}</span>
          <span className="spread-pill">{t('metrics.thursdaySpread', { count: spread.thursday })}</span>
        </div>
        <span className="metric-foot">{t('metrics.flexibleOnly')}</span>
      </div>

      <div className="metric">
        <span className="metric-label">{t('metrics.closest')}</span>
        <span className={`metric-value tone-${gapBroken ? 'bad' : closest === null ? 'neutral' : 'good'}`}>
          {closest === null ? '—' : number(closest)}
          <span className="metric-value-sub"> {t('metrics.restDays', { count: closest ?? 0 })}</span>
        </span>
        <div className="gap-scale" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={`gap-tick ${closest !== null && n <= closest ? 'on' : ''} ${n < gap ? 'under' : ''}`}
            />
          ))}
          <span className="gap-scale-label">{t('metrics.min', { count: gap })}</span>
        </div>
        <span className="metric-foot">
          {gapBroken
            ? t('metrics.belowRule', { count: gap })
            : t('metrics.spacingScore', { score: number(Number(result.spacingCost.toFixed(1))) })}
        </span>
      </div>

      <button type="button" className="metric metric-button" onClick={onJumpToChecks}>
        <span className="metric-label">{t('metrics.checks')}</span>
        <span className={`metric-value tone-${errors > 0 ? 'bad' : notes > 0 ? 'warn' : 'good'}`}>
          {number(errors + notes)}
          <span className="metric-value-sub"> {t('metrics.issues', { count: errors + notes })}</span>
        </span>
        <div className="severity-row">
          <span className={`severity-chip ${errors > 0 ? 'is-error' : 'is-clear'}`}>
            {t('metrics.blocking', { count: errors })}
          </span>
          <span className={`severity-chip ${notes > 0 ? 'is-warn' : 'is-clear'}`}>
            {t('metrics.notes', { count: notes })}
          </span>
        </div>
        <span className="metric-foot">
          {errors + notes === 0 ? t('metrics.allHold') : t('metrics.openChecklist')}{' '}
          <span className="dir-arrow" aria-hidden="true">
            →
          </span>
        </span>
      </button>
    </div>
  )
}
