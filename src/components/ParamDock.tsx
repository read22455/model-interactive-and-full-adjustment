import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { SolveResult } from '../lib/scheduler'
import { MONTH_NAMES, type MonthSettings, type Worker } from '../lib/model'
import { parseDayList, parseHolidays } from '../lib/month'
import { IconChevronDown, IconDice, IconLock, IconPlus, IconTrash } from './icons'

interface ParamDockProps {
  settings: MonthSettings
  workers: Worker[]
  result: SolveResult
  pinCount: number
  onSettings: (patch: Partial<MonthSettings>, label: string, coalesceKey?: string) => void
  onWorker: (workerId: string, patch: Partial<Worker>, label: string, coalesceKey?: string) => void
  onAddWorker: () => void
  onRemoveWorker: (workerId: string) => void
  onReroll: () => void
  onClearPins: () => void
}

function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  id: string
}) {
  return (
    <label className="switch-row" htmlFor={id}>
      <span className="switch-label">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-knob" aria-hidden="true" />
      </button>
    </label>
  )
}

function TokenField({
  id,
  label,
  value,
  max,
  hint,
  onChange,
}: {
  id: string
  label: string
  value: number[]
  max: number
  hint?: string
  onChange: (next: number[]) => void
}) {
  const [text, setText] = useState(value.join(', '))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(value.join(', '))
  }, [value])

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        {hint && <span className="field-hint">{hint}</span>}
      </label>
      <input
        id={id}
        className="input"
        type="text"
        inputMode="numeric"
        placeholder="e.g. 5, 12"
        value={text}
        onFocus={() => {
          focused.current = true
        }}
        onBlur={() => {
          focused.current = false
          setText(value.join(', '))
        }}
        onChange={(event) => {
          const raw = event.target.value
          setText(raw)
          const parsed = parseDayList(raw, max)
          const same = parsed.length === value.length && parsed.every((n, i) => n === value[i])
          if (!same) onChange(parsed)
        }}
      />
      <span className="field-count">
        {value.length === 0 ? 'none' : `${value.length} day${value.length === 1 ? '' : 's'}`}
      </span>
    </div>
  )
}

function NumberField({
  id,
  label,
  value,
  min,
  max,
  autoLabel,
  onChange,
}: {
  id: string
  label: string
  value: number | null
  min: number
  max: number
  autoLabel: string
  onChange: (next: number | null) => void
}) {
  const [text, setText] = useState(value === null ? '' : String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(value === null ? '' : String(value))
  }, [value])

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        <span className="field-hint">{value === null ? autoLabel : 'exact'}</span>
      </label>
      <div className="input-row">
        <input
          id={id}
          className="input"
          type="number"
          min={min}
          max={max}
          inputMode="numeric"
          placeholder="Auto"
          value={text}
          onFocus={() => {
            focused.current = true
          }}
          onBlur={() => {
            focused.current = false
            setText(value === null ? '' : String(value))
          }}
          onChange={(event) => {
            const raw = event.target.value
            setText(raw)
            if (raw.trim() === '') {
              if (value !== null) onChange(null)
              return
            }
            const n = Number.parseInt(raw, 10)
            if (Number.isNaN(n)) return
            const clamped = Math.min(max, Math.max(min, n))
            if (clamped !== value) onChange(clamped)
          }}
        />
        {value !== null && (
          <button
            type="button"
            className="mini-btn"
            onClick={() => onChange(null)}
            aria-label={`${label}: back to automatic`}
            title="Back to automatic"
          >
            Auto
          </button>
        )}
      </div>
    </div>
  )
}

function WorkerCard({
  worker,
  result,
  maxDay,
  expanded,
  onToggle,
  onWorker,
  onRemove,
}: {
  worker: Worker
  result: SolveResult
  maxDay: number
  expanded: boolean
  onToggle: () => void
  onWorker: (patch: Partial<Worker>, label: string, coalesceKey?: string) => void
  onRemove: () => void
}) {
  const stats = result.stats.find((s) => s.workerId === worker.id)
  return (
    <div
      className={`worker-card ${worker.include ? '' : 'is-excluded'} ${expanded ? 'is-expanded' : ''}`}
      style={{ '--w': worker.color } as CSSProperties}
    >
      <div className="worker-card-head">
        <button
          type="button"
          className="icon-btn chevron"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${worker.name} settings`}
        >
          <IconChevronDown className={`chevron-icon ${expanded ? 'is-open' : ''}`} />
        </button>
        <span className="worker-dot worker-dot-lg" aria-hidden="true" />
        <label className="sr-only" htmlFor={`name-${worker.id}`}>
          Worker name
        </label>
        <input
          id={`name-${worker.id}`}
          className="name-input"
          value={worker.name}
          onChange={(e) => onWorker({ name: e.target.value }, 'Worker renamed', `name-${worker.id}`)}
          maxLength={18}
        />
        <span className="worker-mini" aria-hidden="true">
          {stats ? `${stats.total}d · ${stats.weekend}w` : '—'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={worker.include}
          aria-label={`${worker.include ? 'Exclude' : 'Include'} ${worker.name}`}
          className={`switch switch-sm ${worker.include ? 'is-on' : ''}`}
          onClick={() => onWorker({ include: !worker.include }, worker.include ? 'Worker excluded' : 'Worker included')}
        >
          <span className="switch-knob" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn danger-hover"
          onClick={onRemove}
          aria-label={`Remove ${worker.name}`}
          title="Remove worker"
        >
          <IconTrash size={14} />
        </button>
      </div>

      {expanded && (
        <div className="worker-card-body">
          <TokenField
            id={`off-${worker.id}`}
            label="Days off"
            value={worker.daysOff}
            max={maxDay}
            onChange={(next) => onWorker({ daysOff: next }, `${worker.name} days off`, `off-${worker.id}`)}
          />
          <TokenField
            id={`fixed-${worker.id}`}
            label="Fixed dates"
            value={worker.fixedDates}
            max={maxDay}
            onChange={(next) => onWorker({ fixedDates: next }, `${worker.name} fixed dates`, `fixed-${worker.id}`)}
          />
          <div className="field-grid">
            <NumberField
              id={`count-${worker.id}`}
              label="Days"
              value={worker.fixedCount}
              min={0}
              max={maxDay}
              autoLabel="auto"
              onChange={(next) => onWorker({ fixedCount: next }, `${worker.name} day count`)}
            />
            <NumberField
              id={`wq-${worker.id}`}
              label="Weekend"
              value={worker.weekendQuota}
              min={0}
              max={12}
              autoLabel="auto"
              onChange={(next) => onWorker({ weekendQuota: next }, `${worker.name} weekend quota`)}
            />
            <NumberField
              id={`tq-${worker.id}`}
              label="Thursdays"
              value={worker.thuQuota}
              min={0}
              max={6}
              autoLabel="auto"
              onChange={(next) => onWorker({ thuQuota: next }, `${worker.name} Thursday quota`)}
            />
          </div>
          <div className="toggles">
            <Switch
              id={`block-${worker.id}`}
              label="Blocked weekend"
              checked={worker.blockedWeekend}
              onChange={(next) => onWorker({ blockedWeekend: next }, `${worker.name} blocked weekend`)}
            />
            <Switch
              id={`wed-${worker.id}`}
              label="Wants Wednesday"
              checked={worker.wantsWednesday}
              onChange={(next) => onWorker({ wantsWednesday: next }, `${worker.name} Wednesday`)}
            />
          </div>
          {stats && (
            <p className="worker-statline">
              {stats.total} shifts · {stats.weekend} weekend · {stats.thursday} Thu · {stats.wednesday} Wed ·
              min rest {stats.minRest === null ? '—' : stats.minRest}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function ParamDock({
  settings,
  workers,
  result,
  pinCount,
  onSettings,
  onWorker,
  onAddWorker,
  onRemoveWorker,
  onReroll,
  onClearPins,
}: ParamDockProps) {
  const [expandedId, setExpandedId] = useState<string | null>(workers[0]?.id ?? null)
  const maxDay = new Date(settings.year, settings.month, 0).getDate()
  const [holidayDraft, setHolidayDraft] = useState(settings.holidays.join(', '))
  const holidayFocused = useRef(false)
  useEffect(() => {
    if (!holidayFocused.current) {
      setHolidayDraft(settings.holidays.join(', '))
    }
  }, [settings.holidays])

  return (
    <div className="dock" id="param-dock">
      <div className="dock-head">
        <div>
          <h2 className="section-title">Parameters</h2>
          <p className="section-sub">Every change re-solves the month instantly.</p>
        </div>
        <span className="dock-count">{workers.filter((w) => w.include).length} active</span>
      </div>

      <section className="dock-section" aria-labelledby="dock-rules">
        <h3 id="dock-rules" className="dock-section-title">
          Month &amp; rules
        </h3>
        <div className="field-grid field-grid-2">
          <div className="field">
            <label htmlFor="month-select" className="field-label">
              Month
            </label>
            <select
              id="month-select"
              className="input select"
              value={settings.month}
              onChange={(e) => onSettings({ month: Number(e.target.value) }, 'Month changed')}
            >
              {MONTH_NAMES.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="year-input" className="field-label">
              Year
            </label>
            <input
              id="year-input"
              className="input"
              type="number"
              min={2020}
              max={2100}
              value={settings.year}
              onChange={(e) => {
                const year = Number.parseInt(e.target.value, 10)
                if (!Number.isNaN(year) && year >= 2020 && year <= 2100) {
                  onSettings({ year }, 'Year changed', 'year')
                }
              }}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="holidays" className="field-label">
            Holidays
            <span className="field-hint">weekend days</span>
          </label>
          <input
            id="holidays"
            className="input"
            type="text"
            placeholder="e.g. 8, 25"
            value={holidayDraft}
            onFocus={() => {
              holidayFocused.current = true
            }}
            onBlur={() => {
              holidayFocused.current = false
              setHolidayDraft(settings.holidays.join(', '))
            }}
            onChange={(e) => {
              const raw = e.target.value
              setHolidayDraft(raw)
              const parsed = parseHolidays(raw, settings.year, settings.month)
              const same =
                parsed.length === settings.holidays.length &&
                parsed.every((n, i) => n === settings.holidays[i])
              if (!same) onSettings({ holidays: parsed }, 'Holidays changed', 'holidays')
            }}
          />
          <span className="field-note">
            Holidays are promoted to weekend days; a holiday Friday or Saturday stays weekend.
          </span>
        </div>

        <div className="field">
          <span className="field-label" id="gap-label">
            Rest between shifts
          </span>
          <div className="segmented" role="group" aria-labelledby="gap-label">
            {[2, 3, 4].map((value) => (
              <button
                key={value}
                type="button"
                className={`segment ${settings.gap === value ? 'is-active' : ''}`}
                aria-pressed={settings.gap === value}
                onClick={() =>
                  onSettings({ gap: value as MonthSettings['gap'] }, `Rest gap set to ${value} days`)
                }
              >
                {value} days
              </button>
            ))}
          </div>
          <span className="field-note">
            The spec default is 3. Lower values fit more shifts but flag every closer pair.
          </span>
        </div>

        <div className="seed-row">
          <div>
            <span className="field-label">Seed</span>
            <code className="seed">{settings.seed}</code>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReroll}>
            <IconDice size={14} /> Reroll
          </button>
        </div>
      </section>

      <section className="dock-section" aria-labelledby="dock-workers">
        <div className="dock-section-head">
          <h3 id="dock-workers" className="dock-section-title">
            Workers
          </h3>
          <span className="dock-count">{workers.length}</span>
        </div>
        <div className="worker-list">
          {workers.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              result={result}
              maxDay={maxDay}
              expanded={expandedId === worker.id}
              onToggle={() => setExpandedId(expandedId === worker.id ? null : worker.id)}
              onWorker={(patch, label, key) => onWorker(worker.id, patch, label, key)}
              onRemove={() => onRemoveWorker(worker.id)}
            />
          ))}
        </div>
        <button type="button" className="btn btn-dashed" onClick={onAddWorker}>
          <IconPlus size={14} /> Add worker
        </button>
      </section>

      <section className="dock-section">
        <div className="dock-section-head">
          <h3 className="dock-section-title">Pins</h3>
          <span className="dock-count">{pinCount}</span>
        </div>
        <p className="field-note">
          Pinned days survive every re-solve and reroll. Pick a day on the roster to pin it.
        </p>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onClearPins}
          disabled={pinCount === 0}
        >
          <IconLock size={13} /> Clear all pins
        </button>
      </section>

      <details className="dock-help">
        <summary>How this model decides</summary>
        <ol>
          <li>Every day gets exactly one worker; days off and pinned days are hard stops.</li>
          <li>Weekend and Thursday counts are balanced separately from ordinary days.</li>
          <li>Fixed counts, weekend and Thursday quotas are exact where the gap allows.</li>
          <li>A blocked weekend ties a Thursday to its Saturday and the Wednesday six days later.</li>
          <li>A wants-Wednesday worker holds exactly one, preferring the Friday five days before.</li>
          <li>Swaps then spread shifts out; anything still broken is listed under rule checks.</li>
        </ol>
      </details>
    </div>
  )
}
