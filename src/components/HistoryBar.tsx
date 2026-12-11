import { useEffect, useRef } from 'react'
import { useI18n } from '../lib/i18n'
import type { Preset } from '../hooks/useWorkbench'
import type { WorkbenchState } from '../lib/model'
import { SCENARIO_IDS, type ScenarioId } from '../lib/scenarios'
import { IconClose, IconLayers, IconRedo, IconTrash, IconUndo } from './icons'

interface HistoryBarProps {
  history: { id: string | number; label: { key: string; params?: Record<string, string | number> }; at: number }[]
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
  const { t, number, time } = useI18n()
  const entry = history[pointer]
  const label = entry ? t(entry.label.key as Parameters<typeof t>[0], entry.label.params) : t('history.sessionOpened')
  return (
    <div className="history-bar" aria-label={t('history.aria')}>
      <div className="history-controls">
        <button
          type="button"
          className="icon-btn"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label={t('topbar.undo')}
          title={t('topbar.undoTitle')}
        >
          <IconUndo size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label={t('topbar.redo')}
          title={t('topbar.redoTitle')}
        >
          <IconRedo size={15} />
        </button>
      </div>
      <div className="history-main">
        <div className="history-text">
          <span className="history-step">
            {t('history.step', { step: number(pointer + 1), total: number(history.length) })}
          </span>
          <span className="history-label">{label}</span>
          <span className="history-time">{time(entry?.at ?? Date.now())}</span>
        </div>
        <input
          className="history-slider"
          type="range"
          min={0}
          max={Math.max(0, history.length - 1)}
          step={1}
          value={pointer}
          onChange={(e) => onGoto(Number(e.target.value))}
          aria-label={t('history.scrubAria')}
          aria-valuetext={t('history.scrubValue', {
            step: number(pointer + 1),
            total: number(history.length),
            label,
          })}
        />
      </div>
      <span className="history-hint">
        {pointer < history.length - 1 ? t('history.scrubbing') : t('history.live')}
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
  const { t, number, monthYear, plain } = useI18n()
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

  const activeWorkers = state.workers.filter((w) => w.include).length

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
            <p className="eyebrow">{t('presets.eyebrow')}</p>
            <h2 id="presets-title">{t('presets.title')}</h2>
            <p className="section-sub">{t('presets.sub')}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('presets.close')}>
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
            {t('presets.nameLabel')}
          </label>
          <input
            id="preset-name"
            ref={nameRef}
            className="input"
            placeholder={t('presets.namePlaceholder')}
            maxLength={48}
          />
          <button type="submit" className="btn btn-primary">
            {t('presets.save')}
          </button>
        </form>
        <p className="dialog-current">
          {t('presets.current', {
            month: monthYear(state.settings.year, state.settings.month),
            workers: number(activeWorkers),
            pins: number(state.pins.length),
          })}
        </p>

        <div className="preset-columns">
          <section aria-labelledby="saved-presets">
            <h3 id="saved-presets" className="dock-section-title">
              {t('presets.yours')}
            </h3>
            {presets.length === 0 ? (
              <div className="preset-empty">
                <IconLayers size={18} />
                <p>{t('presets.empty')}</p>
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
                        {t('presets.meta', {
                          month: monthYear(preset.state.settings.year, preset.state.settings.month),
                          workers: number(preset.state.workers.length),
                          seed: plain(preset.state.settings.seed),
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger-hover"
                      onClick={() => onDelete(preset.id)}
                      aria-label={t('presets.deleteAria', { name: preset.name })}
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
              {t('presets.starters')}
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
                    <span className="preset-name">{t(`scenario.${id}.name`)}</span>
                    <span className="preset-meta">{t(`scenario.${id}.desc`)}</span>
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
