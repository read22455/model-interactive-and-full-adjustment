import type { CSSProperties } from 'react'
import type { SolveResult } from '../lib/scheduler'
import type { Worker } from '../lib/model'
import { firstWeekdayOffset, formatDow, WEEKDAY_LABELS } from '../lib/month'
import { tint } from '../lib/color'
import { IconLock } from './icons'

interface CalendarGridProps {
  result: SolveResult
  workers: Worker[]
  year: number
  month: number
  monthLabel: string
  pins: { day: number; workerId: string | null }[]
  selectedDay: number | null
  focusedWorker: string | null
  onSelect: (day: number) => void
}

export function CalendarGrid({
  result,
  workers,
  year,
  month,
  monthLabel,
  pins,
  selectedDay,
  focusedWorker,
  onSelect,
}: CalendarGridProps) {
  const offset = firstWeekdayOffset(year, month)
  const workerById = new Map(workers.map((w) => [w.id, w]))
  const pinnedDays = new Set(pins.map((p) => p.day))
  const blockDays = new Set<number>()
  for (const block of result.blocks) {
    blockDays.add(block.thursday)
    if (block.saturday !== null) blockDays.add(block.saturday)
    if (block.wednesday !== null) blockDays.add(block.wednesday)
  }
  const now = new Date()
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() + 1 === month

  return (
    <section className="calendar-card" aria-label={`${monthLabel} roster`}>
      <div className="calendar-head">
        <div>
          <h2 className="section-title">Month roster</h2>
          <p className="section-sub">
            {monthLabel} · Friday and Saturday are weekend days; Thursday counts on its own.
          </p>
        </div>
        <ul className="legend" aria-label="Legend">
          <li>
            <span className="legend-swatch cat-weekend" aria-hidden="true" /> Weekend
          </li>
          <li>
            <span className="legend-swatch cat-thursday" aria-hidden="true" /> Thursday
          </li>
          <li>
            <span className="legend-swatch cat-holiday" aria-hidden="true" /> Holiday
          </li>
          <li>
            <span className="legend-swatch cat-block" aria-hidden="true" /> Block
          </li>
        </ul>
      </div>

      <div className="calendar-grid" role="group" aria-label="Days of the month">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="dow-head" aria-hidden="true">
            {label}
          </div>
        ))}
        {Array.from({ length: offset }).map((_, i) => (
          <div key={`blank-${i}`} className="day-blank" aria-hidden="true" />
        ))}
        {result.days.map((info) => {
          const assignedId = result.assignment[info.day - 1]
          const worker = assignedId ? workerById.get(assignedId) : undefined
          const pinned = pinnedDays.has(info.day)
          const isToday = isCurrentMonth && info.day === now.getDate()
          const isSelected = selectedDay === info.day
          const dim =
            focusedWorker !== null && assignedId !== null && assignedId !== focusedWorker
          const catLabel =
            info.category === 'weekend' ? 'Weekend' : info.category === 'thursday' ? 'Thursday' : 'Ordinary day'
          const classes = [
            'day-cell',
            `is-${info.category}`,
            info.holiday ? 'is-holiday' : '',
            pinned ? 'is-pinned' : '',
            isSelected ? 'is-selected' : '',
            isToday ? 'is-today' : '',
            blockDays.has(info.day) ? 'is-block' : '',
            assignedId === null ? 'is-open' : '',
            dim ? 'is-dim' : '',
          ]
            .filter(Boolean)
            .join(' ')
          const label = `${formatDow(info.dow)} ${info.day} ${monthLabel}${info.holiday ? ', holiday' : ''}, ${catLabel}, ${
            worker ? worker.name : 'open'
          }${pinned ? ', pinned' : ''}`
          return (
            <button
              key={info.day}
              type="button"
              className={classes}
              onClick={() => onSelect(info.day)}
              aria-pressed={isSelected}
              aria-label={label}
              title={label}
            >
              <span className="day-top">
                <span className="day-num">{info.day}</span>
                <span className="day-badges">
                  {info.holiday && <span className="day-tag tag-holiday">Holiday</span>}
                  {pinned && <IconLock size={11} className="pin-mark" />}
                  {blockDays.has(info.day) && <span className="block-mark" title="Blocked weekend" />}
                </span>
              </span>
              {worker ? (
                <span
                  className="worker-chip"
                  style={{ '--w': worker.color, '--w-soft': tint(worker.color, 0.11) } as CSSProperties}
                >
                  <span className="worker-dot" aria-hidden="true" />
                  <span className="worker-chip-name">{worker.name}</span>
                  <span className="worker-initial" aria-hidden="true">
                    {worker.name.trim().charAt(0).toUpperCase()}
                  </span>
                </span>
              ) : (
                <span className="open-chip">Open day</span>
              )}
              <span className="day-foot">{catLabel}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
