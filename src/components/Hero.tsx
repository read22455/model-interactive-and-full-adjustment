import { IconCheck, IconSparkle } from './icons'

interface HeroProps {
  monthLabel: string
  coverage: { assigned: number; total: number }
  workerCount: number
  issueCount: number
  onOpenWorkbench: () => void
}

export function Hero({ monthLabel, coverage, workerCount, issueCount, onOpenWorkbench }: HeroProps) {
  const pct = coverage.total > 0 ? Math.round((coverage.assigned / coverage.total) * 100) : 0
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow">
          <IconSparkle size={13} /> Interactive model · live session
        </p>
        <h1 id="hero-title">Adjust anything, see it the same frame</h1>
        <p className="hero-body">
          Drag a control, watch the roster respond in real time. Every change is recorded,
          reversible, and readable at a glance.
        </p>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onOpenWorkbench}>
            Open the workbench
          </button>
          <span className="hero-hint">Reroll with R · undo with Z</span>
        </div>
      </div>
      <div className="hero-panel" aria-label="Session summary">
        <div className="hero-panel-head">
          <span className="hero-panel-title">{monthLabel}</span>
          <span className="pill pill-live">
            <span className="live-dot" aria-hidden="true" /> Live
          </span>
        </div>
        <div className="hero-metrics">
          <div>
            <span className="hero-metric-value">{pct}%</span>
            <span className="hero-metric-label">
              {coverage.assigned} of {coverage.total} days covered
            </span>
          </div>
          <div>
            <span className="hero-metric-value">{workerCount}</span>
            <span className="hero-metric-label">{workerCount === 1 ? 'worker' : 'workers'} in the pool</span>
          </div>
        </div>
        <ul className="hero-list">
          <li>
            <IconCheck size={14} /> Parameter dock with instant model feedback
          </li>
          <li>
            <IconCheck size={14} /> Change history you can scrub and restore
          </li>
          <li>
            <IconCheck size={14} /> Presets that save the exact state you tuned
          </li>
        </ul>
        <p className="hero-panel-foot" aria-live="polite">
          {issueCount === 0
            ? 'Every rule holds for this roster.'
            : `${issueCount} rule ${issueCount === 1 ? 'check needs' : 'checks need'} a look.`}
        </p>
      </div>
    </section>
  )
}
