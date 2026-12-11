import type { SolveResult } from '../lib/scheduler'
import type { MonthSettings } from '../lib/model'

interface MetricsStripProps {
  result: SolveResult
  gap: MonthSettings['gap']
  onJumpToChecks: () => void
}

export function MetricsStrip({ result, gap, onJumpToChecks }: MetricsStripProps) {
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
    <div className="metrics" aria-label="Live model metrics">
      <div className="metric">
        <span className="metric-label">Coverage</span>
        <span className="metric-value">
          {coverage.assigned}
          <span className="metric-value-sub"> / {coverage.total} days</span>
        </span>
        <div className="meter" aria-hidden="true">
          <div className="meter-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="metric-foot">
          {openDays === 0 ? 'Every day has exactly one owner' : `${openDays} day${openDays === 1 ? '' : 's'} deliberately open`}
        </span>
      </div>

      <div className="metric">
        <span className="metric-label">Fairness</span>
        <span className={`metric-value tone-${spreadTone}`}>
          ±{spread.total}
          <span className="metric-value-sub"> {spread.total === 1 ? 'day' : 'days'} spread</span>
        </span>
        <div className="spread-row">
          <span className="spread-pill">Weekend ±{spread.weekend}</span>
          <span className="spread-pill">Thu ±{spread.thursday}</span>
        </div>
        <span className="metric-foot">Flexible workers only; quotas stay exact</span>
      </div>

      <div className="metric">
        <span className="metric-label">Closest shifts</span>
        <span className={`metric-value tone-${gapBroken ? 'bad' : closest === null ? 'neutral' : 'good'}`}>
          {closest === null ? '—' : closest}
          <span className="metric-value-sub"> {closest === 1 ? 'day' : 'days'} rest</span>
        </span>
        <div className="gap-scale" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={`gap-tick ${closest !== null && n <= closest ? 'on' : ''} ${n < gap ? 'under' : ''}`}
            />
          ))}
          <span className="gap-scale-label">min {gap}</span>
        </div>
        <span className="metric-foot">
          {gapBroken ? `Below the ${gap}-day rule — see checks` : `Spacing score ${result.spacingCost.toFixed(1)}`}
        </span>
      </div>

      <button type="button" className="metric metric-button" onClick={onJumpToChecks}>
        <span className="metric-label">Rule checks</span>
        <span className={`metric-value tone-${errors > 0 ? 'bad' : notes > 0 ? 'warn' : 'good'}`}>
          {errors + notes}
          <span className="metric-value-sub"> {errors + notes === 1 ? 'issue' : 'issues'}</span>
        </span>
        <div className="severity-row">
          <span className={`severity-chip ${errors > 0 ? 'is-error' : 'is-clear'}`}>
            {errors} blocking
          </span>
          <span className={`severity-chip ${notes > 0 ? 'is-warn' : 'is-clear'}`}>{notes} notes</span>
        </div>
        <span className="metric-foot">
          {errors + notes === 0 ? 'All checks hold' : 'Open the checklist'} <span aria-hidden="true">→</span>
        </span>
      </button>
    </div>
  )
}
