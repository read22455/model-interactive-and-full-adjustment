import { useEffect, useRef } from 'react'
import type { Preset } from '../hooks/useWorkbench'
import { MONTH_NAMES, type WorkbenchState } from '../lib/model'
import { SCENARIO_IDS, type ScenarioId } from '../lib/scenarios'
import { IconClose, IconLayers, IconRedo, IconTrash, IconUndo } from './icons'

interface HistoryBarProps {
  history: { id: string | number; label: string; at: number }[]
  pointer: number
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onGoto: (index: number) => void
}

export function HistoryBar({
  history,
  pointer,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onGoto,
}: HistoryBarProps) {
  const entry = history[pointer]
  return (
    <div className="history-bar" aria-label="Change history">
      <div className="history-controls">
        <button
          type="button"
          className="icon-btn"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo change"
          title="Undo (Z)"
        >
          <IconUndo size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo change"
          title="Redo (Shift Z)"
        >
          <IconRedo size={15} />
        </button>
      </div>
      <div className="history-main">
        <div className="history-text">
          <span className="history-step">
            {pointer + 1} / {history.length}
          </span>
          <span className="history-label">{entry?.label ?? 'Session opened'}</span>
          <span className="history-time">
            {new Date(entry?.at ?? Date.now()).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
        <input
          className="history-slider"
          type="range"
          min={0}
          max={Math.max(0, history.length - 1)}
          step={1}
          value={pointer}
          onChange={(e) => onGoto(Number(e.target.value))}
          aria-label="Scrub change history"
          aria-valuetext={`Step ${pointer + 1} of ${history.length}: ${entry?.label ?? ''}`}
        />
      </div>
      <span className="history-hint">
        {pointer < history.length - 1 ? 'Scrubbing back in time' : 'Live'}
      </span>
    </div>
  )
}

interface PresetsDialogProps {
  open: boolean
  presets: Preset[]
  state: WorkbenchState
  onClose: () => void
  onSave: (name: string) => void
  onLoad: (preset: Preset) => void
  onDelete: (id: string) => void
  onScenario: (id: ScenarioId) => void
}

const SCENARIO_INFO: Record<ScenarioId, { name: string; desc: string }> = {
  clinic: { name: 'Clinic · 6 workers', desc: 'One blocked weekend, one Wednesday request, fixed totals.' },
  retail: { name: 'Retail · 8 workers', desc: 'Two blocked weekends and a manager on fixed dates.' },
  cafe: { name: 'Cafe · 5 workers', desc: 'Tight pool, two fixed dates and a short absence.' },
}

export function PresetsDialog({
  open,
  presets,
  state,
  onClose,
  onSave,
  onLoad,
  onDelete,
  onScenario,
}: PresetsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      const timer = window.setTimeout(() => nameRef.current?.focus(), 40)
      return () => window.clearTimeout(timer)
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="presets-dialog"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose()
      }}
      aria-labelledby="presets-title"
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <div>
            <p className="eyebrow">Saved states</p>
            <h2 id="presets-title">Presets</h2>
            <p className="section-sub">
              A preset stores workers, quotas, pins and rules exactly as tuned.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close presets">
            <IconClose />
          </button>
        </div>

        <form
          className="preset-save"
          onSubmit={(e) => {
            e.preventDefault()
            const value = nameRef.current?.value ?? ''
            if (value.trim().length === 0) return
            onSave(value)
            onClose()
          }}
        >
          <label htmlFor="preset-name" className="sr-only">
            Preset name
          </label>
          <input
            id="preset-name"
            ref={nameRef}
            className="input"
            placeholder="Name this state, e.g. December tight cover"
            maxLength={48}
          />
          <button type="submit" className="btn btn-primary">
            Save preset
          </button>
        </form>
        <p className="dialog-current">
          Current: {MONTH_NAMES[state.settings.month - 1]} {state.settings.year} ·{' '}
          {state.workers.filter((w) => w.include).length} active workers · {state.pins.length} pin
          {state.pins.length === 1 ? '' : 's'}
        </p>

        <div className="preset-columns">
          <section aria-labelledby="saved-presets">
            <h3 id="saved-presets" className="dock-section-title">
              Your presets
            </h3>
            {presets.length === 0 ? (
              <div className="preset-empty">
                <IconLayers size={18} />
                <p>No saved presets yet. Tune a roster, then save it here.</p>
              </div>
            ) : (
              <ul className="preset-list">
                {presets.map((preset) => (
                  <li key={preset.id} className="preset-item">
                    <button
                      type="button"
                      className="preset-load"
                      onClick={() => {
                        onLoad(preset)
                        onClose()
                      }}
                    >
                      <span className="preset-name">{preset.name}</span>
                      <span className="preset-meta">
                        {MONTH_NAMES[preset.state.settings.month - 1]} {preset.state.settings.year} ·{' '}
                        {preset.state.workers.length} workers · seed {preset.state.settings.seed}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger-hover"
                      onClick={() => onDelete(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                    >
                      <IconTrash size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="scenario-presets">
            <h3 id="scenario-presets" className="dock-section-title">
              Starter scenarios
            </h3>
            <ul className="preset-list">
              {SCENARIO_IDS.map((id) => (
                <li key={id} className="preset-item">
                  <button
                    type="button"
                    className="preset-load"
                    onClick={() => {
                      onScenario(id)
                      onClose()
                    }}
                  >
                    <span className="preset-name">{SCENARIO_INFO[id].name}</span>
                    <span className="preset-meta">{SCENARIO_INFO[id].desc}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </dialog>
  )
}
