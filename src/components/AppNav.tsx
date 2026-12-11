import { useI18n } from '../lib/i18n'
import { IconCalendar, IconLayers, IconShield, IconSliders, IconUsers } from './icons'

export type WorkbenchTab = 'roster' | 'team' | 'checks' | 'year'

interface AppNavProps {
  tab: WorkbenchTab
  issueCount: number
  onChange: (tab: WorkbenchTab) => void
  onAdjust: () => void
}

const TABS: { id: WorkbenchTab; key: 'nav.roster' | 'nav.team' | 'nav.checks' | 'nav.year'; icon: typeof IconCalendar }[] = [
  { id: 'roster', key: 'nav.roster', icon: IconCalendar },
  { id: 'team', key: 'nav.team', icon: IconUsers },
  { id: 'checks', key: 'nav.checks', icon: IconShield },
  { id: 'year', key: 'nav.year', icon: IconLayers },
]

export function AppNav({ tab, issueCount, onChange, onAdjust }: AppNavProps) {
  const { t, number } = useI18n()
  return (
    <nav className="app-nav" aria-label={t('nav.sections')}>
      <div className="app-nav-inner" role="tablist">
        {TABS.map(({ id, key, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`app-nav-item ${tab === id ? 'is-active' : ''}`}
            onClick={() => onChange(id)}
          >
            <span className="app-nav-icon">
              <Icon size={20} />
              {id === 'checks' && issueCount > 0 && (
                <span className="app-nav-badge" aria-label={t('nav.issueBadge', { count: issueCount })}>
                  {number(issueCount)}
                </span>
              )}
            </span>
            <span className="app-nav-label">{t(key)}</span>
          </button>
        ))}
        <button type="button" className="app-nav-item app-nav-adjust" onClick={onAdjust}>
          <span className="app-nav-icon">
            <IconSliders size={20} />
          </span>
          <span className="app-nav-label">{t('nav.adjust')}</span>
        </button>
      </div>
    </nav>
  )
}
