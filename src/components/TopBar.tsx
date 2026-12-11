import { useEffect, useRef, useState } from 'react'
import { LOCALES, LOCALE_LABEL, isLocale, useI18n } from '../lib/i18n'
import {
  IconBookmark,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconDice,
  IconDownload,
  IconRedo,
  IconSliders,
  IconUndo,
} from './icons'

interface TopBarProps {
  monthLabel: string
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onShiftMonth: (delta: number) => void
  onReroll: () => void
  onOpenPresets: () => void
  onCopy: () => void
  onDownload: () => void
  onOpenDock: () => void
  soundOn: boolean
  onToggleSound: () => void
}

export function TopBar({
  monthLabel,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onShiftMonth,
  onReroll,
  onOpenPresets,
  onCopy,
  onDownload,
  onOpenDock,
  soundOn,
  onToggleSound,
}: TopBarProps) {
  const { t, locale, setLocale } = useI18n()
  const [exportOpen, setExportOpen] = useState(false)
  const exportRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!exportOpen) return
    const onDown = (event: PointerEvent) => {
      if (exportRef.current && !exportRef.current.contains(event.target as Node)) {
        setExportOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [exportOpen])

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
            <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="currentColor" opacity="0.12" />
            <path d="M7 9h10M7 13h6M7 17h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <span className="brand-text">
          <span className="brand-name">{t('app.name')}</span>
          <span className="brand-sub">{t('app.tagline')}</span>
        </span>
      </div>

      <div className="month-stepper" role="group" aria-label={t('topbar.monthGroup')}>
        <button
          type="button"
          className="icon-btn nav-dir"
          onClick={() => onShiftMonth(-1)}
          aria-label={t('topbar.prevMonth')}
          title={t('topbar.prevMonth')}
        >
          <IconChevronLeft />
        </button>
        <span className="month-label" aria-live="polite">
          {monthLabel}
        </span>
        <button
          type="button"
          className="icon-btn nav-dir"
          onClick={() => onShiftMonth(1)}
          aria-label={t('topbar.nextMonth')}
          title={t('topbar.nextMonth')}
        >
          <IconChevronRight />
        </button>
      </div>

      <div className="topbar-actions">
        <label className="lang-picker">
          <span className="sr-only">{t('topbar.language')}</span>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3.8 9.5h16.4M3.8 14.5h16.4M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5S9.6 5.9 12 3.5z" stroke="currentColor" strokeWidth="1.4" />
          </svg>
          <select
            id="locale-select"
            className="lang-select"
            value={locale}
            aria-label={t('topbar.language')}
            onChange={(event) => {
              const next = event.target.value
              if (isLocale(next)) setLocale(next)
            }}
          >
            {LOCALES.map((code) => (
              <option key={code} value={code} lang={code}>
                {LOCALE_LABEL[code]}
              </option>
            ))}
          </select>
        </label>

        <div className="undo-group" role="group" aria-label={t('topbar.historyGroup')}>
          <button
            type="button"
            className="icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label={t('topbar.undo')}
            title={t('topbar.undoTitle')}
          >
            <IconUndo />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label={t('topbar.redo')}
            title={t('topbar.redoTitle')}
          >
            <IconRedo />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onOpenPresets}
          title={t('topbar.presets')}
        >
          <IconBookmark />
          <span className="btn-label">{t('topbar.presets')}</span>
        </button>
        <div className="menu-wrap" ref={exportRef}>
          <button
            type="button"
            className="btn btn-ghost"
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((v) => !v)}
            title={t('topbar.exportTitle')}
          >
            <IconDownload />
            <span className="btn-label">{t('topbar.export')}</span>
          </button>
          {exportOpen && (
            <div className="menu" role="menu" aria-label={t('topbar.export')}>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setExportOpen(false)
                  onCopy()
                }}
              >
                <IconCopy />
                {t('topbar.copyExcel')}
                <span className="menu-hint">TSV</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setExportOpen(false)
                  onDownload()
                }}
              >
                <IconDownload />
                {t('topbar.downloadCsv')}
                <span className="menu-hint">.csv</span>
              </button>
            </div>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={onReroll} title={t('topbar.rerollTitle')}>
          <IconDice />
          <span className="btn-label">{t('topbar.reroll')}</span>
        </button>
        <button
          type="button"
          className="icon-btn sound-toggle"
          data-silent="true"
          onClick={onToggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? t('topbar.soundOffAria') : t('topbar.soundOnAria')}
          title={soundOn ? t('topbar.soundOnTitle') : t('topbar.soundOffTitle')}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
            <path
              d="M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {soundOn ? (
              <path d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
        </button>
        <button
          type="button"
          className="btn btn-ghost dock-toggle"
          onClick={onOpenDock}
          aria-label={t('topbar.openParams')}
        >
          <IconSliders />
        </button>
      </div>
    </header>
  )
}
