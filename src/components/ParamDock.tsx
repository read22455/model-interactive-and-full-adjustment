import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useI18n, msg, type MsgSpec } from '../lib/i18n'
import type { SolveResult } from '../lib/scheduler'
import { daysInMonth, type MonthSettings, type Worker } from '../lib/model'
import { parseDayList, parseHolidays } from '../lib/month'
import { IconChevronDown, IconDice, IconLock, IconPlus, IconTrash } from './icons'

interface ParamDockProps {
  settings: MonthSettings
  workers: Worker[]
  result: SolveResult
  pinCount: number
  onSettings: (patch: Partial<MonthSettings>, label: MsgSpec, coalesceKey?: string) => void
  onWorker: (workerId: string, patch: Partial<Worker>, label: MsgSpec, coalesceKey?: string) => void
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
  placeholder,
  onChange,
}: {
  id: string
  label: string
  value: number[]
  max: number
  hint?: string
  placeholder: string
  onChange: (next: number[]) => void
}) {
  const { t, number } = useI18n()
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
        placeholder={placeholder}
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
        {value.length === 0 ? t('field.none') : t('field.dayCount', { count: number(value.length) })}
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
  const { t } = useI18n()
  const [text, setText] = useState(value === null ? '' : String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(value === null ? '' : String(value))
  }, [value])

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        <span className="field-hint">{value === null ? autoLabel : t('field.exact')}</span>
      </label>
      <div className="input-row">
        <input
          id={id}
          className="input"
          type="number"
          min={min}
          max={max}
          inputMode="numeric"
          placeholder={t('field.auto')}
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
            aria-label={t('field.backToAutoAria', { label })}
            title={t('field.backToAuto')}
          >
            {t('field.auto')}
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
  onWorker: (patch: Partial<Worker>, label: MsgSpec, coalesceKey?: string) => void
  onRemove: () => void
}) {
  const { t, number } = useI18n()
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
          aria-label={t(expanded ? 'worker.collapseAria' : 'worker.expandAria', { name: worker.name })}
        >
          <IconChevronDown className={`chevron-icon ${expanded ? 'is-open' : ''}`} />
        </button>
        <span className="worker-dot worker-dot-lg" aria-hidden="true" />
        <label className="sr-only" htmlFor={`name-${worker.id}`}>
          {t('worker.nameLabel')}
        </label>
        <input
          id={`name-${worker.id}`}
          className="name-input"
          value={worker.name}
          onChange={(e) => onWorker({ name: e.target.value }, msg('history.workerRenamed'), `name-${worker.id}`)}
          maxLength={18}
        />
        <span className="worker-mini" aria-hidden="true">
          {stats ? t('worker.miniStats', { days: number(stats.total), weekends: number(stats.weekend) }) : '—'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={worker.include}
          aria-label={t(worker.include ? 'worker.excludeAria' : 'worker.includeAria', { name: worker.name })}
          className={`switch switch-sm ${worker.include ? 'is-on' : ''}`}
          onClick={() =>
            onWorker(
              { include: !worker.include },
              msg(worker.include ? 'history.workerExcluded' : 'history.workerIncluded'),
            )
          }
        >
          <span className="switch-knob" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn danger-hover"
          onClick={onRemove}
          aria-label={t('worker.removeAria', { name: worker.name })}
          title={t('worker.removeTitle')}
        >
          <IconTrash size={14} />
        </button>
      </div>

      {expanded && (
        <div className="worker-card-body">
          <TokenField
            id={`off-${worker.id}`}
            label={t('worker.daysOff')}
            placeholder={t('field.dayExample')}
            value={worker.daysOff}
            max={maxDay}
            onChange={(next) =>
              onWorker({ daysOff: next }, msg('history.daysOffChanged', { name: worker.name }), `off-${worker.id}`)
            }
          />
          <TokenField
            id={`fixed-${worker.id}`}
            label={t('worker.fixedDates')}
            placeholder={t('field.dayExample')}
            value={worker.fixedDates}
            max={maxDay}
            onChange={(next) =>
              onWorker(
                { fixedDates: next },
                msg('history.fixedDatesChanged', { name: worker.name }),
                `fixed-${worker.id}`,
              )
            }
          />
          <div className="field-grid">
            <NumberField
              id={`count-${worker.id}`}
              label={t('worker.days')}
              value={worker.fixedCount}
              min={0}
              max={maxDay}
              autoLabel={t('field.auto')}
              onChange={(next) =>
                onWorker({ fixedCount: next }, msg('history.dayCountChanged', { name: worker.name }))
              }
            />
            <NumberField
              id={`wq-${worker.id}`}
              label={t('worker.weekend')}
              value={worker.weekendQuota}
              min={0}
              max={12}
              autoLabel={t('field.auto')}
              onChange={(next) =>
                onWorker({ weekendQuota: next }, msg('history.weekendQuotaChanged', { name: worker.name }))
              }
            />
            <NumberField
              id={`tq-${worker.id}`}
              label={t('worker.thursdays')}
              value={worker.thuQuota}
              min={0}
              max={6}
              autoLabel={t('field.auto')}
              onChange={(next) =>
                onWorker({ thuQuota: next }, msg('history.thursdayQuotaChanged', { name: worker.name }))
              }
            />
          </div>
          <div className="toggles">
            <Switch
              id={`block-${worker.id}`}
              label={t('worker.blockedWeekend')}
              checked={worker.blockedWeekend}
              onChange={(next) =>
                onWorker({ blockedWeekend: next }, msg('history.blockedWeekendChanged', { name: worker.name }))
              }
            />
            <Switch
              id={`wed-${worker.id}`}
              label={t('worker.wantsWednesday')}
              checked={worker.wantsWednesday}
              onChange={(next) =>
                onWorker({ wantsWednesday: next }, msg('history.wednesdayChanged', { name: worker.name }))
              }
            />
          </div>
          {stats && (
            <p className="worker-statline">
              {t('worker.statLine', {
                shifts: number(stats.total),
                weekends: number(stats.weekend),
                thursdays: number(stats.thursday),
                wednesdays: number(stats.wednesday),
                rest: stats.minRest === null ? t('common.dash') : number(stats.minRest),
              })}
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
  const { t, number, monthName, plain } = useI18n()
  const [expandedId, setExpandedId] = useState<string | null>(workers[0]?.id ?? null)
  const maxDay = new Date(settings.year, settings.month, 0).getDate()
  const yearChoices = useMemo(() => {
    const thisYear = new Date().getFullYear()
    const from = Math.min(thisYear, settings.year) - 2
    const to = Math.max(thisYear, settings.year) + 6
    const years: number[] = []
    for (let y = from; y <= to; y += 1) years.push(y)
    return years
  }, [settings.year])

  const changeMonthOrYear = (patch: { month?: number; year?: number }, label: MsgSpec) => {
    const month = patch.month ?? settings.month
    const year = patch.year ?? settings.year
    const limit = daysInMonth(year, month)
    const holidays = settings.holidays.filter((day) => day <= limit)
    onSettings({ ...patch, holidays }, label)
  }
  const [holidayDraft, setHolidayDraft] = useState(settings.holidays.join(', '))
  const holidayFocused = useRef(false)
  useEffect(() => {
    if (!holidayFocused.current) {
      setHolidayDraft(settings.holidays.join(', '))
    }
  }, [settings.holidays])

  const [seedDraft, setSeedDraft] = useState(String(settings.seed))
  const seedFocused = useRef(false)
  useEffect(() => {
    if (!seedFocused.current) setSeedDraft(String(settings.seed))
  }, [settings.seed])
  const commitSeed = () => {
    seedFocused.current = false
    const typed = Number.parseInt(seedDraft, 10)
    if (Number.isNaN(typed) || typed < 1) {
      setSeedDraft(String(settings.seed))
      return
    }
    const seed = Math.min(Math.floor(typed), 999999999)
    setSeedDraft(String(seed))
    if (seed !== settings.seed) onSettings({ seed }, msg('history.seedSet', { seed }))
  }

  return (
    <div className="dock" id="param-dock">
      <div className="dock-head">
        <div>
          <h2 className="section-title">{t('dock.title')}</h2>
          <p className="section-sub">{t('dock.sub')}</p>
        </div>
        <span className="dock-count">{t('dock.active', { count: number(workers.filter((w) => w.include).length) })}</span>
      </div>

      <section className="dock-section" aria-labelledby="dock-rules">
        <h3 id="dock-rules" className="dock-section-title">
          {t('dock.monthAndRules')}
        </h3>
        <div className="field-grid field-grid-2">
          <div className="field">
            <label htmlFor="month-select" className="field-label">
              {t('dock.month')}
            </label>
            <select
              id="month-select"
              className="input select"
              value={settings.month}
              onChange={(e) => changeMonthOrYear({ month: Number(e.target.value) }, msg('history.monthChanged'))}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                <option key={month} value={month}>
                  {monthName(month)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="year-select" className="field-label">
              {t('dock.year')}
              <span className="field-hint">{t('dock.yearHint')}</span>
            </label>
            <select
              id="year-select"
              className="input select"
              value={settings.year}
              onChange={(e) =>
                changeMonthOrYear({ year: Number(e.target.value) }, msg('history.yearChanged', { year: Number(e.target.value) }))
              }
            >
              {yearChoices.map((year) => (
                <option key={year} value={year}>
                  {plain(year)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="holidays" className="field-label">
            {t('dock.holidays')}
            <span className="field-hint">{t('dock.holidaysHint')}</span>
          </label>
          <input
            id="holidays"
            className="input"
            type="text"
            placeholder={t('field.dayExample')}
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
              if (!same) onSettings({ holidays: parsed }, msg('history.holidaysChanged'), 'holidays')
            }}
          />
          <span className="field-note">{t('dock.holidaysNote')}</span>
        </div>

        <div className="field">
          <span className="field-label" id="gap-label">
            {t('dock.gap')}
          </span>
          <div className="segmented" role="group" aria-labelledby="gap-label">
            {[2, 3, 4].map((value) => (
              <button
                key={value}
                type="button"
                className={`segment ${settings.gap === value ? 'is-active' : ''}`}
                aria-pressed={settings.gap === value}
                onClick={() =>
                  onSettings({ gap: value as MonthSettings['gap'] }, msg('history.gapChanged', { count: value }))
                }
              >
                {t('dock.gapDays', { count: value })}
              </button>
            ))}
          </div>
          <span className="field-note">{t('dock.gapNote')}</span>
        </div>

        <div className="seed-row">
          <div className="seed-field">
            <label htmlFor="seed-input" className="field-label">
              {t('dock.seed')}
              <span className="field-hint">{t('dock.seedHint')}</span>
            </label>
            <input
              id="seed-input"
              className="input seed-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={seedDraft}
              onFocus={() => {
                seedFocused.current = true
              }}
              onBlur={commitSeed}
              onChange={(e) => setSeedDraft(e.target.value.replace(/[^\d]/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReroll}>
            <IconDice size={14} /> {t('topbar.reroll')}
          </button>
        </div>
      </section>

      <section className="dock-section" aria-labelledby="dock-workers">
        <div className="dock-section-head">
          <h3 id="dock-workers" className="dock-section-title">
            {t('dock.workers')}
          </h3>
          <span className="dock-count">{number(workers.length)}</span>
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
          <IconPlus size={14} /> {t('dock.addWorker')}
        </button>
      </section>

      <section className="dock-section">
        <div className="dock-section-head">
          <h3 className="dock-section-title">{t('dock.pins')}</h3>
          <span className="dock-count">{number(pinCount)}</span>
        </div>
        <p className="field-note">{t('dock.pinsNote')}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClearPins} disabled={pinCount === 0}>
          <IconLock size={13} /> {t('dock.clearPins')}
        </button>
      </section>

      <details className="dock-help">
        <summary>{t('dock.helpTitle')}</summary>
        <ol>
          <li>{t('dock.help1')}</li>
          <li>{t('dock.help2')}</li>
          <li>{t('dock.help3')}</li>
          <li>{t('dock.help4')}</li>
          <li>{t('dock.help5')}</li>
          <li>{t('dock.help6')}</li>
        </ol>
      </details>
    </div>
  )
}
