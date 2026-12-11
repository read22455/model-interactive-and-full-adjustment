import type { CSSProperties } from 'react'
import { useI18n } from '../lib/i18n'
import type { SolveResult } from '../lib/scheduler'
import type { Worker } from '../lib/model'
import { firstWeekdayOffset } from '../lib/month'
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

/** Monday-first header row, matching the grid offset. */
const HEADER_DOWS = [1, 2, 3, 4, 5, 6, 0]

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
  const { t, number, weekdayShort } = useI18n()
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
    <section className="calendar-card" aria-label={t('cal.aria', { month: monthLabel })}>
      <div className="calendar-head">
        <div>
          <h2 className="section-title">{t('cal.title')}</h2>
          <p className="section-sub">{t('cal.sub', { month: monthLabel })}</p>
        </div>
        <ul className="legend" aria-label={t('cal.legend')}>
          <li>
            <span className="legend-swatch cat-weekend" aria-hidden="true" /> {t('cal.weekend')}
          </li>
          <li>
            <span className="legend-swatch cat-thursday" aria-hidden="true" /> {t('cal.thursday')}
          </li>
          <li>
            <span className="legend-swatch cat-holiday" aria-hidden="true" /> {t('cal.holiday')}
          </li>
          <li>
            <span className="legend-swatch cat-block" aria-hidden="true" /> {t('cal.block')}
          </li>
        </ul>
      </div>

      <div className="calendar-grid" role="group" aria-label={t('cal.days')}>
        {HEADER_DOWS.map((dow) => (
          <div key={dow} className="dow-head" aria-hidden="true">
            {weekdayShort(dow).replace(/\.$/, '')}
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
            info.category === 'weekend'
              ? t('cal.catWeekend')
              : info.category === 'thursday'
                ? t('cal.catThursday')
                : t('cal.catOther')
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
          const owner = worker ? worker.name : t('cal.open')
          const base = t('cal.dayAria', {
            dow: weekdayShort(info.dow),
            day: number(info.day),
            month: monthLabel,
            category: catLabel,
            owner,
          })
          const label = [
            base,
            info.holiday ? t('cal.holidayFlag') : null,
            pinned ? t('cal.pinnedFlag') : null,
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <button
              key={info.day}
              type="button"
              className={classes}
              data-day={info.day}
              onClick={() => onSelect(info.day)}
              aria-pressed={isSelected}
              aria-label={label}
              title={label}
            >
              <span className="day-top">
                <span className="day-num">{number(info.day)}</span>
                <span className="day-badges">
                  {info.holiday && <span className="day-tag tag-holiday">{t('cal.holidayTag')}</span>}
                  {pinned && <IconLock size={11} className="pin-mark" />}
                  {blockDays.has(info.day) && (
                    <span className="block-mark" title={t('cal.blockedWeekend')} />
                  )}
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
                <span className="open-chip">{t('cal.openDay')}</span>
              )}
              <span className="day-foot">{catLabel}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
