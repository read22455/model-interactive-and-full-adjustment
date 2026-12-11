import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { useI18n } from '../lib/i18n'
import type { MsgSpec } from '../lib/message'
import type { WorkbenchState } from '../lib/model'
import { EXAMPLE_SENTENCES, parseSentence, type SpokenRule } from '../lib/plainSpeak'
import { IconCheck, IconChevronRight, IconSparkle } from './icons'

export interface AppliedRuleView {
  id: string
  label: MsgSpec
  detail: MsgSpec
  kind: SpokenRule['kind']
}

interface PlainSpeakProps {
  state: WorkbenchState
  monthLabel: string
  coverage: { assigned: number; total: number }
  workerCount: number
  issueCount: number
  applied: AppliedRuleView[]
  /** Confirmation shown where the rules were applied, not as a floating toast. */
  status: string | null
  onApply: (rules: SpokenRule[]) => void
  onRevert: (id: string) => void
  onOpenWorkbench: () => void
}

const KIND_KEY: Record<SpokenRule['kind'], Parameters<ReturnType<typeof useI18n>['t']>[0]> = {
  'day-off': 'ruleKind.dayOff',
  'day-on': 'ruleKind.dayOn',
  'fixed-date': 'ruleKind.fixedDate',
  count: 'ruleKind.count',
  'open-day': 'ruleKind.openDay',
  separate: 'ruleKind.separate',
  gap: 'ruleKind.gap',
  'weekend-quota': 'ruleKind.weekendQuota',
  'thursday-quota': 'ruleKind.thursdayQuota',
}

export function PlainSpeak({
  state,
  monthLabel,
  coverage,
  workerCount,
  issueCount,
  applied,
  status,
  onApply,
  onRevert,
  onOpenWorkbench,
}: PlainSpeakProps) {
  const { t, number, percent, list, locale } = useI18n()
  const [text, setText] = useState('')
  const [dropped, setDropped] = useState<string[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const parsed = useMemo(() => parseSentence(text, state, list), [text, state, list])
  const ready = parsed.rules.filter((r) => !dropped.includes(r.id))
  const coveragePct = coverage.total > 0 ? Math.round((coverage.assigned / coverage.total) * 100) : 0

  const apply = () => {
    if (ready.length === 0) return
    onApply(ready)
    setText('')
    setDropped([])
  }

  return (
    <section className="speak" aria-labelledby="speak-title">
      <div className="speak-main">
        <p className="eyebrow">{t('speak.eyebrow')}</p>
        <h1 id="speak-title" className="speak-title">
          {t('speak.titleLine1')}
          <br />
          {t('speak.titleLine2')}
        </h1>
        <p className="speak-body">{t('speak.body')}</p>

        <form
          className="speak-bar"
          onSubmit={(event) => {
            event.preventDefault()
            apply()
          }}
        >
          <label className="sr-only" htmlFor="speak-input">
            {t('speak.inputLabel')}
          </label>
          <textarea
            id="speak-input"
            ref={inputRef}
            className="speak-input"
            rows={2}
            dir="ltr"
            lang="en"
            value={text}
            placeholder={t('speak.placeholder')}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                apply()
              }
              if (event.key === 'Escape') {
                setText('')
                setDropped([])
              }
            }}
          />
          <div className="speak-bar-foot">
            <span className="speak-hint">
              {text.trim().length === 0
                ? t('speak.hint')
                : parsed.rules.length === 0
                  ? t('speak.reading')
                  : t('speak.ready', { count: ready.length })}
            </span>
            <button type="submit" className="btn btn-primary speak-go" disabled={ready.length === 0}>
              <IconSparkle />
              {t('speak.apply', { count: ready.length })}
            </button>
          </div>
        </form>
        {locale !== 'en' && <p className="speak-note">{t('speak.engineNote')}</p>}

        <ul className="speak-examples" aria-label={t('speak.examplesAria')}>
          {EXAMPLE_SENTENCES.slice(0, 3).map((line) => (
            <li key={line}>
              <button
                type="button"
                className="example-chip"
                lang="en"
                dir="ltr"
                onClick={() => {
                  setText(line)
                  setDropped([])
                  inputRef.current?.focus()
                }}
              >
                {line.replace(/\.$/, '')}
              </button>
            </li>
          ))}
        </ul>

        {status && (
          <p className="speak-status" role="status">
            <IconCheck /> {status}
          </p>
        )}

        {parsed.rules.length > 0 && (
          <div className="rule-preview" aria-live="polite">
            <p className="rule-preview-head">
              <IconCheck /> {t('speak.readFrom')}
            </p>
            <ul className="rule-list">
              {parsed.rules.map((rule) => {
                const off = dropped.includes(rule.id)
                return (
                  <li key={rule.id} className="rule-card" data-off={off ? 'true' : 'false'}>
                    <span className="rule-kind">{t(KIND_KEY[rule.kind])}</span>
                    <div className="rule-text">
                      <p className="rule-label">{t(rule.label.key, rule.label.params)}</p>
                      <p className="rule-detail">{t(rule.detail.key, rule.detail.params)}</p>
                    </div>
                    <button
                      type="button"
                      className="rule-drop"
                      aria-pressed={off}
                      onClick={() =>
                        setDropped((prev) => (off ? prev.filter((id) => id !== rule.id) : [...prev, rule.id]))
                      }
                    >
                      {off ? t('speak.keep') : t('speak.skip')}
                    </button>
                  </li>
                )
              })}
            </ul>
            {parsed.unmatched.length > 0 && (
              <p className="rule-miss">
                {t('speak.unmatchedFull', {
                  clauses: parsed.unmatched.join(' · '),
                  example: t('speak.unmatchedExample'),
                })}
              </p>
            )}
          </div>
        )}

        {parsed.rules.length === 0 && parsed.unmatched.length > 0 && (
          <p className="rule-miss" aria-live="polite">
            {t('speak.unmatchedShort', { clauses: parsed.unmatched.join(' · ') })}
          </p>
        )}

        {applied.length > 0 && (
          <div className="applied-rules">
            <p className="applied-head">{t('speak.inForce')}</p>
            <ul className="applied-list">
              {applied.map((rule) => {
                const label = t(rule.label.key, rule.label.params)
                return (
                  <li key={rule.id} className="applied-chip">
                    <span className="applied-label">{label}</span>
                    <button
                      type="button"
                      className="applied-undo"
                      onClick={() => onRevert(rule.id)}
                      aria-label={t('speak.undoRuleAria', { label })}
                    >
                      {t('speak.undo')}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      <aside className="speak-panel" aria-label={t('speak.panelAria', { month: monthLabel })}>
        <p className="panel-eyebrow">{monthLabel}</p>
        <div className="panel-ring" style={{ '--pct': coveragePct } as CSSProperties}>
          <span className="panel-pct">{percent(coveragePct)}</span>
          <span className="panel-pct-label">{t('speak.covered')}</span>
        </div>
        <dl className="panel-stats">
          <div>
            <dt>{t('speak.daysFilled')}</dt>
            <dd>{t('speak.ofTotal', { assigned: number(coverage.assigned), total: number(coverage.total) })}</dd>
          </div>
          <div>
            <dt>{t('speak.onTeam')}</dt>
            <dd>{number(workerCount)}</dd>
          </div>
          <div>
            <dt>{t('speak.needsLook')}</dt>
            <dd data-tone={issueCount > 0 ? 'warn' : 'good'}>{number(issueCount)}</dd>
          </div>
        </dl>
        <button type="button" className="panel-link" onClick={onOpenWorkbench}>
          {t('speak.openRoster')} <IconChevronRight />
        </button>
      </aside>
    </section>
  )
}
