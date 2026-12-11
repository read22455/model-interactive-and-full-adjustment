import { IconCalendar, IconLayers, IconShield, IconSliders, IconUsers } from './icons'

export type WorkbenchTab = 'roster' | 'team' | 'checks' | 'year'

interface AppNavProps {
  tab: WorkbenchTab
  issueCount: number
  onChange: (tab: WorkbenchTab) => void
  onAdjust: () => void
}

const TABS: { id: WorkbenchTab; label: string; icon: typeof IconCalendar }[] = [
  { id: 'roster', label: 'Roster', icon: IconCalendar },
  { id: 'team', label: 'Team', icon: IconUsers },
  { id: 'checks', label: 'Checks', icon: IconShield },
  { id: 'year', label: 'Year', icon: IconLayers },
]

export function AppNav({ tab, issueCount, onChange, onAdjust }: AppNavProps) {
  return (
    <nav className="app-nav" aria-label="Workbench sections">
      <div className="app-nav-inner" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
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
                <span className="app-nav-badge" aria-label={`${issueCount} rule issues`}>
                  {issueCount}
                </span>
              )}
            </span>
            <span className="app-nav-label">{label}</span>
          </button>
        ))}
        <button type="button" className="app-nav-item app-nav-adjust" onClick={onAdjust}>
          <span className="app-nav-icon">
            <IconSliders size={20} />
          </span>
          <span className="app-nav-label">Adjust</span>
        </button>
      </div>
    </nav>
  )
}
