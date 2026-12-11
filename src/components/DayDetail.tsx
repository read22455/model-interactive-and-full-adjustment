import type { CSSProperties } from 'react'
import type { SolveResult } from '../lib/scheduler'
import type { MonthSettings, Worker } from '../lib/model'
import { DOW_THURSDAY, DOW_WEDNESDAY, formatDow } from '../lib/month'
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
  const info = result.days[day - 1]
  const assignedId = result.assignment[day - 1]
  const assigned = workers.find((w) => w.id === assignedId) ?? null
  const pinned = pins.find((p) => p.day === day)
  const catLabel =
    info.category === 'weekend' ? 'Weekend' : info.category === 'thursday' ? 'Thursday' : 'Ordinary day'
  const block = result.blocks.find(
    (b) => b.thursday === day || b.saturday === day || b.wednesday === day,
  )
  const blockWorker = block ? workers.find((w) => w.id === block.workerId) ?? null : null

  return (
    <aside className="day-panel" aria-label={`Day ${day} detail`}>
      <div className="day-panel-head">
        <div className="day-panel-title">
          <p className="eyebrow">Day detail</p>
          <h3>
            {formatDow(info.dow)} {day} {monthLabel}
          </h3>
        </div>
        <div className="day-tags">
          <span className={`tag tag-${info.category}`}>{catLabel}</span>
          {info.holiday && <span className="tag tag-holiday">Holiday</span>}
          {pinned && (
            <span className="tag tag-pinned">
              <IconLock size={11} /> Pinned
            </span>
          )}
        </div>
        <button type="button" className="icon-btn day-close" onClick={onClose} aria-label="Close day detail">
          <IconClose />
        </button>
      </div>

      <div className="day-options" role="group" aria-label={`Assign day ${day}`}>
        {workers.map((w) => {
          const isAssigned = assignedId === w.id
          let note: string | null = null
          let disabled = false
          if (!w.include) {
            note = 'Excluded'
            disabled = true
          } else if (w.daysOff.includes(day)) {
            note = 'Day off'
            disabled = true
          } else if (w.blockedWeekend && info.dow === DOW_THURSDAY) {
            note = 'Thursday comes with a block'
            disabled = true
          } else if (isAssigned) {
            note = 'On shift'
          } else {
            const rest = restDaysFor(result, w.id, day)
            if (rest !== null && rest < gap) {
              note = `Only ${rest} rest ${rest === 1 ? 'day' : 'days'}`
              disabled = true
            } else if (
              w.wantsWednesday &&
              info.dow === DOW_WEDNESDAY &&
              result.stats.find((s) => s.workerId === w.id && s.wednesday > 0)
            ) {
              note = 'Already has a Wednesday'
              disabled = true
            } else {
              note = 'Available'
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
              title={disabled ? `${w.name}: ${note}` : `Pin ${day} to ${w.name}`}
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
          title={`Leave day ${day} deliberately open`}
        >
          <span className="open-dot" aria-hidden="true" />
          <span className="day-option-name">Leave open</span>
          <span className="opt-note">No one works</span>
        </button>
      </div>

      <div className="day-panel-foot">
        {block && blockWorker ? (
          <p className="day-note">
            <IconLink size={13} /> Part of {blockWorker.name}&apos;s blocked weekend: Thu {block.thursday}
            {block.saturday !== null ? ` · Sat ${block.saturday}` : ''}
            {block.wednesday !== null ? ` · Wed ${block.wednesday}` : ''}
            {block.complete ? ' (complete)' : ' (incomplete)'}
          </p>
        ) : (
          <p className="day-note">
            {assigned
              ? `${assigned.name} is on. Picking a worker pins the day; the model re-solves around it.`
              : 'This day is deliberately open. Pick a worker to cover it.'}
          </p>
        )}
        {pinned && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onUnpin(day)}>
            Release pin
          </button>
        )}
      </div>
    </aside>
  )
}
