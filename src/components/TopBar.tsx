import { useEffect, useRef, useState } from 'react'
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
}: TopBarProps) {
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
          <span className="brand-name">Shift Workbench</span>
          <span className="brand-sub">Live roster model</span>
        </span>
      </div>

      <div className="month-stepper" role="group" aria-label="Month">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onShiftMonth(-1)}
          aria-label="Previous month"
          title="Previous month"
        >
          <IconChevronLeft />
        </button>
        <span className="month-label" aria-live="polite">
          {monthLabel}
        </span>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onShiftMonth(1)}
          aria-label="Next month"
          title="Next month"
        >
          <IconChevronRight />
        </button>
      </div>

      <div className="topbar-actions">
        <div className="undo-group" role="group" aria-label="History">
          <button
            type="button"
            className="icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Z)"
          >
            <IconUndo />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Shift Z)"
          >
            <IconRedo />
          </button>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onOpenPresets} title="Presets">
          <IconBookmark />
          <span className="btn-label">Presets</span>
        </button>
        <div className="menu-wrap" ref={exportRef}>
          <button
            type="button"
            className="btn btn-ghost"
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((v) => !v)}
            title="Export the month"
          >
            <IconDownload />
            <span className="btn-label">Export</span>
          </button>
          {exportOpen && (
            <div className="menu" role="menu" aria-label="Export">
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
                Copy for Excel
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
                Download CSV
                <span className="menu-hint">.csv</span>
              </button>
            </div>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={onReroll} title="Reroll (R)">
          <IconDice />
          <span className="btn-label">Reroll</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost dock-toggle"
          onClick={onOpenDock}
          aria-label="Open parameters"
        >
          <IconSliders />
        </button>
      </div>
    </header>
  )
}
