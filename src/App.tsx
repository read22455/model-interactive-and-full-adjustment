import { useCallback, useEffect, useRef, useState } from 'react'
import { useWorkbench } from './hooks/useWorkbench'
import { TopBar } from './components/TopBar'
import { Hero } from './components/Hero'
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
import { MONTH_NAMES } from './lib/model'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isCompact() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
}

export default function App() {
  const wb = useWorkbench()
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [focusedWorker, setFocusedWorker] = useState<string | null>(null)
  const [presetsOpen, setPresetsOpen] = useState(false)
  const [dockOpen, setDockOpen] = useState(false)
  const [tab, setTab] = useState<WorkbenchTab>('roster')
  const [toast, setToast] = useState<string | null>(null)

  const notify = useCallback((message: string) => setToast(message), [])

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
        wb.reroll()
        notify('Seed rerolled — same rules, new draw.')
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
  }, [wb, notify])

  const handleCopy = async () => {
    const ok = await copyTSV(wb.state, wb.result)
    notify(ok ? 'Output table copied — paste straight into Excel.' : 'Copy was blocked; use Download CSV.')
  }

  const handleDownload = () => {
    downloadCSV(wb.state, wb.result)
    notify(`Downloaded ${monthFileSlug(wb.state.settings)}.csv`)
  }

  const jumpToDay = (day: number) => {
    changeTab('roster')
    setSelectedDay(day)
    scrollTo(day === 1 ? 'workbench' : 'param-dock')
    window.setTimeout(() => {
      const cell = document.querySelector<HTMLElement>(
        `.day-cell[aria-label^="${MONTH_NAMES[wb.state.settings.month - 1].slice(0, 3)}"]`,
      )
      cell?.focus({ preventScroll: true })
    }, 0)
  }

  const issueCount = wb.result.warnings.filter((w) => w.severity !== 'info').length

  return (
    <div className="app" data-tab={tab}>
      <TopBar
        monthLabel={wb.monthLabel}
        canUndo={wb.canUndo}
        canRedo={wb.canRedo}
        onUndo={wb.undo}
        onRedo={wb.redo}
        onShiftMonth={wb.shiftMonth}
        onReroll={() => {
          wb.reroll()
          notify('Seed rerolled — same rules, new draw.')
        }}
        onOpenPresets={() => setPresetsOpen(true)}
        onCopy={handleCopy}
        onDownload={handleDownload}
        onOpenDock={() => setDockOpen(true)}
      />

      <main className="page">
        <Hero
          monthLabel={wb.monthLabel}
          coverage={wb.result.coverage}
          workerCount={wb.state.workers.filter((w) => w.include).length}
          issueCount={issueCount}
          onOpenWorkbench={openWorkbench}
        />

        <div className="workbench" id="workbench">
          <aside className={`dock-column ${dockOpen ? 'is-sheet-open' : ''}`} aria-label="Parameters">
            <div className="sheet-head">
              <span>Parameters</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDockOpen(false)}
                aria-label="Close parameters"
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
              onReroll={() => {
                wb.reroll()
                notify('Seed rerolled — same rules, new draw.')
              }}
              onClearPins={() => {
                wb.clearPins()
                notify('Pins cleared — the model re-solved freely.')
              }}
            />
          </aside>
          {dockOpen && (
            <div className="sheet-backdrop" onClick={() => setDockOpen(false)} aria-hidden="true" />
          )}

          <section className="canvas" aria-label="Roster canvas">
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
                    monthLabel={wb.monthLabel}
                    onAssign={(day, workerId) => {
                      wb.pinDay(day, workerId)
                      const name = wb.state.workers.find((w) => w.id === workerId)?.name
                      notify(
                        workerId
                          ? `Day ${day} pinned to ${name ?? 'a worker'}.`
                          : `Day ${day} kept open.`,
                      )
                    }}
                    onUnpin={(day) => {
                      wb.unpinDay(day)
                      notify(`Day ${day} released — free to re-solve.`)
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
                monthLabel={wb.monthLabel}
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
          <span>
            Shift Workbench · {wb.monthLabel} · seed {wb.state.settings.seed}
          </span>
          <span>
            Shortcuts: <kbd>R</kbd> reroll · <kbd>Z</kbd> undo · <kbd>Shift</kbd>+<kbd>Z</kbd> redo ·{' '}
            <kbd>Esc</kbd> close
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
          notify(`Preset "${name}" saved.`)
        }}
        onLoad={(preset) => {
          wb.loadPreset(preset)
          notify(`Loaded preset "${preset.name}".`)
        }}
        onDelete={(id) => {
          wb.deletePreset(id)
          notify('Preset deleted.')
        }}
        onScenario={(id) => {
          wb.loadScenario(id)
          notify('Starter scenario loaded.')
        }}
      />

      <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  )
}
