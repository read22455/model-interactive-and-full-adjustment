import { useI18n } from '../lib/i18n'
import { IconCheck, IconSparkle } from './icons'

interface HeroProps {
  monthLabel: string
  coverage: { assigned: number; total: number }
  workerCount: number
  issueCount: number
  onOpenWorkbench: () => void
}

export function Hero({ monthLabel, coverage, workerCount, issueCount, onOpenWorkbench }: HeroProps) {
  const { t, number, percent, locale } = useI18n()
  const pct = coverage.total > 0 ? Math.round((coverage.assigned / coverage.total) * 100) : 0
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow">
          <IconSparkle size={13} /> {t('hero.eyebrow')}
        </p>
        <h1 id="hero-title">{t('hero.title')}</h1>
        <p className="hero-body">{t('hero.body')}</p>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onOpenWorkbench}>
            {t('hero.open')}
          </button>
          <span className="hero-hint">{t('hero.keys')}</span>
        </div>
      </div>
      <div className="hero-panel" aria-label={t('hero.summary')}>
        <div className="hero-panel-head">
          <span className="hero-panel-title">{monthLabel}</span>
          <span className="pill pill-live">
            <span className="live-dot" aria-hidden="true" /> {t('hero.live')}
          </span>
        </div>
        <div className="hero-metrics">
          <div>
            <span className="hero-metric-value">{percent(pct)}</span>
            <span className="hero-metric-label">
              {t('hero.covered', { assigned: number(coverage.assigned), total: number(coverage.total) })}
            </span>
          </div>
          <div>
            <span className="hero-metric-value">{number(workerCount)}</span>
            <span className="hero-metric-label">
              {t('hero.inPool', { count: workerCount })}
            </span>
          </div>
        </div>
        <ul className="hero-list">
          <li>
            <IconCheck size={14} /> {t('hero.point1')}
          </li>
          <li>
            <IconCheck size={14} /> {t('hero.point2')}
          </li>
          <li>
            <IconCheck size={14} /> {t('hero.point3')}
          </li>
        </ul>
        <p className="hero-panel-foot" aria-live="polite">
          {issueCount === 0 ? t('hero.allGood') : t('hero.needsLook', { count: issueCount })}
        </p>
        {locale !== 'en' && <span className="sr-only">{t('app.localeNote')}</span>}
      </div>
    </section>
  )
}
