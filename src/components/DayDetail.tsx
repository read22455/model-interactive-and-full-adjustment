import type { CSSProperties } from 'react'
import { useI18n } from '../lib/i18n'
import type { SolveResult } from '../lib/scheduler'
import type { MonthSettings, Worker } from '../lib/model'
import { DOW_THURSDAY, DOW_WEDNESDAY } from '../lib/month'
import { tint } from '../lib/color'
import { IconCheck, IconClose, IconLink, IconLock } from './icons'

interface DayDetailProps {
  result: SolveResult
  workers: Worker[]
  day: number
  gap: MonthSettings['gap']
  pins: { day: number; workerId: string | null }[]
  monthLabel: string
  onAssign: (day: number, workerId: string | null) => void
  onUnpin: (day: number) => void
  onClose: () => void
}

function restDaysFor(result: SolveResult, workerId: string, day: number): number | null {
  let best: number | null = null
  for (let d = 1; d <= result.assignment.length; d++) {
    if (d === day || result.assignment[d - 1] !== workerId) continue
    const rest = Math.abs(d - day) - 1
    if (best === null || rest < best) best = rest
  }
  return best
}

export function DayDetail({
  result,
  workers,
  day,
  gap,
  pins,
  monthLabel,
  onAssign,
  onUnpin,
  onClose,
}: DayDetailProps) {
  const { t, number, weekdayShort } = useI18n()
  const info = result.days[day - 1]
  const assignedId = result.assignment[day - 1]
  const assigned = workers.find((w) => w.id === assignedId) ?? null
  const pinned = pins.find((p) => p.day === day)
  const catLabel =
    info.category === 'weekend'
      ? t('cal.catWeekend')
      : info.category === 'thursday'
        ? t('cal.catThursday')
        : t('cal.catOther')
  const block = result.blocks.find(
    (b) => b.thursday === day || b.saturday === day || b.wednesday === day,
  )
  const blockWorker = block ? workers.find((w) => w.id === block.workerId) ?? null : null

  return (
    <aside className="day-panel" aria-label={t('detail.aria', { day: number(day) })}>
      <div className="day-panel-head">
        <div className="day-panel-title">
          <p className="eyebrow">{t('detail.eyebrow')}</p>
          <h3>
            {weekdayShort(info.dow)} {number(day)} {monthLabel}
          </h3>
        </div>
        <div className="day-tags">
          <span className={`tag tag-${info.category}`}>{catLabel}</span>
          {info.holiday && <span className="tag tag-holiday">{t('cal.holiday')}</span>}
          {pinned && (
            <span className="tag tag-pinned">
              <IconLock size={11} /> {t('detail.pinned')}
            </span>
          )}
        </div>
        <button
          type="button"
          className="icon-btn day-close"
          onClick={onClose}
          aria-label={t('detail.close')}
        >
          <IconClose />
        </button>
      </div>

      <div className="day-options" role="group" aria-label={t('detail.assignAria', { day: number(day) })}>
        {workers.map((w) => {
          const isAssigned = assignedId === w.id
          let note: string | null = null
          let disabled = false
          if (!w.include) {
            note = t('detail.excluded')
            disabled = true
          } else if (w.daysOff.includes(day)) {
            note = t('detail.dayOff')
            disabled = true
          } else if (w.blockedWeekend && info.dow === DOW_THURSDAY) {
            note = t('detail.thursdayBlock')
            disabled = true
          } else if (isAssigned) {
            note = t('detail.onShift')
          } else {
            const rest = restDaysFor(result, w.id, day)
            if (rest !== null && rest < gap) {
              note = t('detail.onlyRest', { count: rest })
              disabled = true
            } else if (
              w.wantsWednesday &&
              info.dow === DOW_WEDNESDAY &&
              result.stats.find((s) => s.workerId === w.id && s.wednesday > 0)
            ) {
              note = t('detail.hasWednesday')
              disabled = true
            } else {
              note = t('detail.available')
            }
          }
          return (
            <button
              key={w.id}
              type="button"
              className={`day-option ${isAssigned ? 'is-assigned' : ''}`}
              style={{ '--w': w.color, '--w-soft': tint(w.color, 0.09) } as CSSProperties}
              aria-pressed={isAssigned}
              disabled={disabled}
              onClick={() => onAssign(day, w.id)}
              title={disabled ? `${w.name}: ${note}` : t('detail.pinTo', { day: number(day), name: w.name })}
            >
              <span className="worker-dot" aria-hidden="true" />
              <span className="day-option-name">{w.name}</span>
              {isAssigned ? (
                <span className="opt-note opt-on">
                  <IconCheck size={12} /> {note}
                </span>
              ) : (
                <span className={`opt-note ${disabled ? 'opt-off' : ''}`}>{note}</span>
              )}
            </button>
          )
        })}
        <button
          type="button"
          className={`day-option day-option-open ${assignedId === null ? 'is-assigned' : ''}`}
          aria-pressed={assignedId === null}
          onClick={() => onAssign(day, null)}
          title={t('detail.leaveOpenAria', { day: number(day) })}
        >
          <span className="open-dot" aria-hidden="true" />
          <span className="day-option-name">{t('detail.leaveOpen')}</span>
          <span className="opt-note">{t('detail.noOne')}</span>
        </button>
      </div>

      <div className="day-panel-foot">
        {block && blockWorker ? (
          <p className="day-note">
            <IconLink size={13} />{' '}
            {t('detail.blockNote', {
              name: blockWorker.name,
              thu: number(block.thursday),
              sat: block.saturday === null ? '' : ` · ${weekdayShort(6)} ${number(block.saturday)}`,
              wed: block.wednesday === null ? '' : ` · ${weekdayShort(3)} ${number(block.wednesday)}`,
            })}{' '}
            {block.complete ? t('detail.complete') : t('detail.incomplete')}
          </p>
        ) : (
          <p className="day-note">
            {assigned
              ? t('detail.assignedNote', { name: assigned.name })
              : t('detail.openNote')}
          </p>
        )}
        {pinned && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onUnpin(day)}>
            {t('detail.releasePin')}
          </button>
        )}
      </div>
    </aside>
  )
}
