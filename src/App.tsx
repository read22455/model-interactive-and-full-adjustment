import { useCallback, useEffect, useRef, useState } from 'react'
import { useWorkbench } from './hooks/useWorkbench'
import { TopBar } from './components/TopBar'
import { PlainSpeak } from './components/PlainSpeak'
import { MetricsStrip } from './components/MetricsStrip'
import { CalendarGrid } from './components/CalendarGrid'
import { DayDetail } from './components/DayDetail'
import { ParamDock } from './components/ParamDock'
import { WorkerTable } from './components/WorkerTable'
import { WarningsPanel } from './components/WarningsPanel'
import { HistoryBar, PresetsDialog } from './components/HistoryBar'
import { AppNav, type WorkbenchTab } from './components/AppNav'
import { YearView } from './components/YearView'
import { IconClose } from './components/icons'
import { copyTSV, downloadCSV, monthFileSlug } from './lib/exporters'
import type { WorkbenchState } from './lib/model'
import { applyRule, type SpokenRule } from './lib/plainSpeak'
import { msg, useI18n } from './lib/i18n'
import type { MsgSpec } from './lib/message'
import { play, setSoundEnabled, soundEnabled } from './lib/sound'

interface LiveRule {
  id: string
  label: MsgSpec
  detail: MsgSpec
  kind: SpokenRule['kind']
  revert: (state: WorkbenchState) => WorkbenchState
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isCompact() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
}

export default function App() {
  const wb = useWorkbench()
  const { t, number, monthYear, plain } = useI18n()
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [focusedWorker, setFocusedWorker] = useState<string | null>(null)
  const [presetsOpen, setPresetsOpen] = useState(false)
  const [dockOpen, setDockOpen] = useState(false)
  const [tab, setTab] = useState<WorkbenchTab>('roster')
  const [toast, setToast] = useState<string | null>(null)
  const [live, setLive] = useState<LiveRule[]>([])
  const [spokenStatus, setSpokenStatus] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(soundEnabled)

  const monthLabel = monthYear(wb.state.settings.year, wb.state.settings.month)
  const notify = useCallback((message: string) => setToast(message), [])

  /** Tactile tick on every real control, so taps feel physical on a phone. */
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      const control = target?.closest('button, [role="button"], .day-cell, .nav-tab, .example-chip')
      if (!control || control.getAttribute('data-silent') === 'true' || control.hasAttribute('disabled')) return
      play('tap')
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  const applySpoken = useCallback(
    (rules: SpokenRule[]) => {
      let sim = wb.state
      const added: LiveRule[] = []
      for (const rule of rules) {
        const next = applyRule(sim, rule)
        added.push({
          id: `${rule.id}-${Math.random().toString(36).slice(2, 8)}`,
          label: rule.label,
          detail: rule.detail,
          kind: rule.kind,
          revert: next.revert,
        })
        sim = next.state
      }
      wb.commit(rules.length === 1 ? msg('history.ruleApplied') : msg('history.rulesApplied', { count: rules.length }), () => sim)
      setLive((prev) => [...prev, ...added])
      play('apply')
      setSpokenStatus(
        rules.length === 1
          ? t('speak.appliedOne', { label: t(rules[0].label.key, rules[0].label.params) })
          : t('speak.appliedMany', { count: number(rules.length) }),
      )
    },
    [wb, t, number],
  )

  const revertRule = useCallback(
    (id: string) => {
      const item = live.find((r) => r.id === id)
      if (!item) return
      wb.commit(msg('history.ruleUndone'), (current) => item.revert(current))
      setLive((prev) => prev.filter((r) => r.id !== id))
      play('undo')
      setSpokenStatus(t('speak.removed', { label: t(item.label.key, item.label.params) }))
    },
    [live, wb, t],
  )

  const toggleSound = useCallback(() => {
    const next = !soundOn
    setSoundOn(next)
    setSoundEnabled(next)
  }, [soundOn])

  // Rules are written against one month's dates; a new month starts clean.
  useEffect(() => {
    setLive([])
    setSpokenStatus(null)
  }, [wb.state.settings.year, wb.state.settings.month])

  useEffect(() => {
    if (toast === null) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const overlayOpen = dockOpen || presetsOpen || selectedDay !== null
  const canGoBack = overlayOpen || tab !== 'roster'
  const pushedHistory = useRef(false)

  useEffect(() => {
    if (canGoBack && !pushedHistory.current) {
      pushedHistory.current = true
      window.history.pushState({ workbench: true }, '')
    } else if (!canGoBack && pushedHistory.current) {
      pushedHistory.current = false
      window.history.back()
    }
  }, [canGoBack])

  useEffect(() => {
    const onPop = () => {
      pushedHistory.current = false
      if (dockOpen) {
        setDockOpen(false)
        return
      }
      if (selectedDay !== null) {
        setSelectedDay(null)
        return
      }
      if (presetsOpen) {
        setPresetsOpen(false)
        return
      }
      if (tab !== 'roster') setTab('roster')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [dockOpen, selectedDay, presetsOpen, tab])

  const changeTab = useCallback((next: WorkbenchTab) => {
    setTab(next)
    if (isCompact()) {
      const behavior = prefersReducedMotion() ? 'auto' : 'smooth'
      document.querySelector<HTMLElement>('.page')?.scrollTo({ top: 0, behavior })
      window.scrollTo({ top: 0, behavior })
    }
  }, [])

  const scrollTo = useCallback((id: string) => {
    const el = document.getElementById(id)
    el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }, [])

  const openWorkbench = useCallback(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setDockOpen(true)
      return
    }
    scrollTo('param-dock')
    window.setTimeout(() => {
      const first = document.querySelector<HTMLElement>(
        '#param-dock select, #param-dock input',
      )
      first?.focus({ preventScroll: true })
    }, 350)
  }, [scrollTo])

  const rerollWithNotice = useCallback(() => {
    wb.reroll()
    notify(t('notice.rerolled'))
  }, [wb, notify, t])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (event.key === 'Escape') {
        setSelectedDay(null)
        setDockOpen(false)
        return
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        rerollWithNotice()
      } else if (event.key === 'z') {
        event.preventDefault()
        wb.undo()
      } else if (event.key === 'Z') {
        event.preventDefault()
        wb.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [wb, rerollWithNotice])

  const exportText = { t, monthYear: monthLabel }

  const handleCopy = async () => {
    const ok = await copyTSV(wb.state, wb.result, exportText)
    notify(ok ? t('notice.copied') : t('notice.copyBlocked'))
  }

  const handleDownload = () => {
    downloadCSV(wb.state, wb.result, exportText)
    notify(t('notice.downloaded', { file: `${monthFileSlug(wb.state.settings)}.csv` }))
  }

  const jumpToDay = (day: number) => {
    changeTab('roster')
    setSelectedDay(day)
    scrollTo(day === 1 ? 'workbench' : 'param-dock')
    window.setTimeout(() => {
      const cell = document.querySelector<HTMLElement>(`.day-cell[data-day="${day}"]`)
      cell?.focus({ preventScroll: true })
    }, 0)
  }

  const issueCount = wb.result.warnings.filter((w) => w.severity !== 'info').length

  return (
    <div className="app" data-tab={tab}>
      <TopBar
        monthLabel={monthLabel}
        canUndo={wb.canUndo}
        canRedo={wb.canRedo}
        onUndo={wb.undo}
        onRedo={wb.redo}
        onShiftMonth={wb.shiftMonth}
        onReroll={rerollWithNotice}
        onOpenPresets={() => setPresetsOpen(true)}
        onCopy={handleCopy}
        onDownload={handleDownload}
        onOpenDock={() => setDockOpen(true)}
        soundOn={soundOn}
        onToggleSound={toggleSound}
      />

      <main className="page">
        <PlainSpeak
          state={wb.state}
          monthLabel={monthLabel}
          coverage={wb.result.coverage}
          workerCount={wb.state.workers.filter((w) => w.include).length}
          issueCount={issueCount}
          applied={live}
          status={spokenStatus}
          onApply={applySpoken}
          onRevert={revertRule}
          onOpenWorkbench={openWorkbench}
        />

        <div className="workbench" id="workbench">
          <aside className={`dock-column ${dockOpen ? 'is-sheet-open' : ''}`} aria-label={t('dock.title')}>
            <div className="sheet-head">
              <span>{t('dock.title')}</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDockOpen(false)}
                aria-label={t('dock.close')}
              >
                <IconClose />
              </button>
            </div>
            <ParamDock
              settings={wb.state.settings}
              workers={wb.state.workers}
              result={wb.result}
              pinCount={wb.state.pins.length}
              onSettings={wb.updateSettings}
              onWorker={(id, patch, label, key) => wb.updateWorker(id, patch, label, key)}
              onAddWorker={wb.addWorker}
              onRemoveWorker={wb.removeWorker}
              onReroll={rerollWithNotice}
              onClearPins={() => {
                wb.clearPins()
                notify(t('notice.pinsCleared'))
              }}
            />
          </aside>
          {dockOpen && (
            <div className="sheet-backdrop" onClick={() => setDockOpen(false)} aria-hidden="true" />
          )}

          <section className="canvas" aria-label={t('canvas.aria')}>
            <div className="tab-panel" data-panel="roster">
              <MetricsStrip
                result={wb.result}
                gap={wb.state.settings.gap}
                onJumpToChecks={() => {
                  changeTab('checks')
                  scrollTo('rule-checks')
                }}
              />

              {selectedDay !== null && (
                <>
                  <DayDetail
                    result={wb.result}
                    workers={wb.state.workers}
                    day={selectedDay}
                    gap={wb.state.settings.gap}
                    pins={wb.state.pins}
                    monthLabel={monthLabel}
                    onAssign={(day, workerId) => {
                      wb.pinDay(day, workerId)
                      play('tap')
                      const worker = workerId ? wb.state.workers.find((w) => w.id === workerId) : null
                      notify(
                        worker
                          ? t('notice.pinned', { day: number(day), name: worker.name })
                          : t('notice.keptOpen', { day: number(day) }),
                      )
                    }}
                    onUnpin={(day) => {
                      wb.unpinDay(day)
                      notify(t('notice.released', { day: number(day) }))
                    }}
                    onClose={() => setSelectedDay(null)}
                  />
                  <div
                    className="sheet-backdrop sheet-backdrop-day"
                    onClick={() => setSelectedDay(null)}
                    aria-hidden="true"
                  />
                </>
              )}

              <CalendarGrid
                result={wb.result}
                workers={wb.state.workers}
                year={wb.state.settings.year}
                month={wb.state.settings.month}
                monthLabel={monthLabel}
                pins={wb.state.pins}
                selectedDay={selectedDay}
                focusedWorker={focusedWorker}
                onSelect={(day) => setSelectedDay((current) => (current === day ? null : day))}
              />
            </div>

            <div className="lower-grid">
              <div className="tab-panel" data-panel="team">
                <WorkerTable
                  result={wb.result}
                  workers={wb.state.workers}
                  gap={wb.state.settings.gap}
                  focusedWorker={focusedWorker}
                  onFocus={setFocusedWorker}
                />
              </div>
              <div className="tab-panel" data-panel="checks" id="rule-checks">
                <WarningsPanel
                  warnings={wb.result.warnings}
                  result={wb.result}
                  workers={wb.state.workers}
                  onJump={jumpToDay}
                />
              </div>
              <div className="tab-panel" data-panel="year">
                <YearView
                  state={wb.state}
                  onNotify={notify}
                  onOpenMonth={(month) => {
                    wb.setMonth(wb.state.settings.year, month)
                    changeTab('roster')
                    scrollTo('workbench')
                  }}
                />
              </div>
            </div>

            <div className="tab-panel" data-panel="roster">
              <HistoryBar
                history={wb.history}
                pointer={wb.pointer}
                canUndo={wb.canUndo}
                canRedo={wb.canRedo}
                onUndo={wb.undo}
                onRedo={wb.redo}
                onGoto={wb.goto}
              />
            </div>
          </section>
        </div>

        <footer className="page-foot">
          <span>{t('foot.line', { month: monthLabel, seed: plain(wb.state.settings.seed) })}</span>
          <span className="foot-keys">
            {t('foot.shortcuts')} <kbd>R</kbd> {t('foot.reroll')} <kbd>Z</kbd> {t('foot.undo')}{' '}
            <kbd>Shift</kbd>+<kbd>Z</kbd> {t('foot.redo')} <kbd>Esc</kbd> {t('foot.close')}
          </span>
        </footer>
      </main>

      <AppNav
        tab={tab}
        issueCount={issueCount}
        onChange={changeTab}
        onAdjust={() => setDockOpen(true)}
      />

      <PresetsDialog
        open={presetsOpen}
        presets={wb.presets}
        state={wb.state}
        onClose={() => setPresetsOpen(false)}
        onSave={(name) => {
          wb.savePreset(name)
          notify(t('notice.presetSaved', { name }))
        }}
        onLoad={(preset) => {
          wb.loadPreset(preset)
          notify(t('notice.presetLoaded', { name: preset.name }))
        }}
        onDelete={(id) => {
          wb.deletePreset(id)
          notify(t('notice.presetDeleted'))
        }}
        onScenario={(id) => {
          wb.loadScenario(id)
          notify(t('notice.scenarioLoaded'))
        }}
      />

      <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  )
}
