import { useCallback, useEffect, useMemo, useState } from 'react'
import { solve } from '../lib/scheduler'
import { defaultState, WORKER_COLORS, type WorkbenchState, type Worker } from '../lib/model'
import { scenario, type ScenarioId } from '../lib/scenarios'
import { msg, useI18n, type MsgSpec } from '../lib/i18n'

export interface HistoryEntry {
  id: string
  /** Catalog reference, so the history reads in whatever language is chosen. */
  label: MsgSpec
  at: number
  state: WorkbenchState
  coalesceKey?: string
}

export interface Preset {
  id: string
  name: string
  savedAt: number
  state: WorkbenchState
}

interface Doc {
  history: HistoryEntry[]
  pointer: number
}

const SESSION_KEY = 'shift-workbench.session.v1'
const PRESET_KEY = 'shift-workbench.presets.v1'
const COALESCE_MS = 1100

function loadSession(): WorkbenchState {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as WorkbenchState
    if (!parsed?.settings || !Array.isArray(parsed.workers) || parsed.workers.length === 0) {
      return defaultState()
    }
    // Sessions saved before weekend pairs existed carry no `pairs` list.
    return { ...parsed, settings: { ...parsed.settings, pairs: parsed.settings.pairs ?? [] } }
  } catch {
    return defaultState()
  }
}

export function loadPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(PRESET_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Preset[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writePresets(presets: Preset[]) {
  try {
    localStorage.setItem(PRESET_KEY, JSON.stringify(presets))
  } catch {
    /* storage full or blocked: presets stay in memory for this session */
  }
}

export function useWorkbench() {
  const { t } = useI18n()
  const [doc, setDoc] = useState<Doc>(() => ({
    history: [{ id: 'init', label: msg('history.sessionOpened'), at: Date.now(), state: loadSession() }],
    pointer: 0,
  }))
  const [presets, setPresets] = useState<Preset[]>(() => loadPresets())

  const state = doc.history[doc.pointer].state
  const result = useMemo(() => solve(state.settings, state.workers, state.pins), [state])

  useEffect(() => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(state))
    } catch {
      /* ignore quota errors */
    }
  }, [state])

  const commit = useCallback(
    (label: MsgSpec, updater: (current: WorkbenchState) => WorkbenchState, coalesceKey?: string) => {
      setDoc((prev) => {
        const base = prev.history.slice(0, prev.pointer + 1)
        const last = base[base.length - 1]
        const now = Date.now()
        const nextState = updater(last.state)
        const merge =
          coalesceKey !== undefined &&
          last.coalesceKey === coalesceKey &&
          now - last.at < COALESCE_MS
        if (merge) {
          const history = [...base]
          history[history.length - 1] = { ...last, state: nextState, at: now, label }
          return { history, pointer: history.length - 1 }
        }
        const entry: HistoryEntry = {
          id: nextId(),
          label,
          at: now,
          state: nextState,
          coalesceKey,
        }
        return { history: [...base, entry], pointer: base.length }
      })
    },
    [],
  )

  const reset = useCallback((next: WorkbenchState, label: MsgSpec) => {
    setDoc({
      history: [{ id: nextId(), label, at: Date.now(), state: next }],
      pointer: 0,
    })
  }, [])

  const undo = useCallback(() => {
    setDoc((prev) => ({ ...prev, pointer: Math.max(0, prev.pointer - 1) }))
  }, [])

  const redo = useCallback(() => {
    setDoc((prev) => ({ ...prev, pointer: Math.min(prev.history.length - 1, prev.pointer + 1) }))
  }, [])

  const goto = useCallback((index: number) => {
    setDoc((prev) => ({
      ...prev,
      pointer: Math.max(0, Math.min(prev.history.length - 1, index)),
    }))
  }, [])

  const updateSettings = useCallback(
    (patch: Partial<WorkbenchState['settings']>, label: MsgSpec, coalesceKey?: string) => {
      commit(
        label,
        (current) => ({ ...current, settings: { ...current.settings, ...patch } }),
        coalesceKey,
      )
    },
    [commit],
  )

  const updateWorker = useCallback(
    (workerId: string, patch: Partial<Worker>, label: MsgSpec, coalesceKey?: string) => {
      commit(
        label,
        (current) => ({
          ...current,
          workers: current.workers.map((w) => (w.id === workerId ? { ...w, ...patch } : w)),
        }),
        coalesceKey,
      )
    },
    [commit],
  )

  const shiftMonth = useCallback(
    (delta: number) => {
      commit(msg('history.monthChanged'), (current) => {
        let month = current.settings.month + delta
        let year = current.settings.year
        if (month < 1) {
          month = 12
          year -= 1
        } else if (month > 12) {
          month = 1
          year += 1
        }
        return {
          ...current,
          settings: { ...current.settings, month, year, holidays: [] },
          pins: [],
        }
      })
    },
    [commit],
  )

  const setMonth = useCallback(
    (year: number, month: number) => {
      commit(msg('history.monthChanged'), (current) => ({
        ...current,
        settings: { ...current.settings, year, month, holidays: [] },
        pins: [],
      }))
    },
    [commit],
  )

  const reroll = useCallback(() => {
    commit(msg('history.rerolled'), (current) => ({
      ...current,
      settings: { ...current.settings, seed: Math.floor(Math.random() * 900000) + 100000 },
    }))
  }, [commit])

  const pinDay = useCallback(
    (day: number, workerId: string | null) => {
      const worker = workerId ? state.workers.find((w) => w.id === workerId) : null
      commit(
        workerId
          ? msg('history.pinned', { day, name: worker?.name ?? t('history.aWorker') })
          : msg('history.keptOpen', { day }),
        (current) => ({
          ...current,
          pins: [...current.pins.filter((p) => p.day !== day), { day, workerId }],
        }),
      )
    },
    [commit, state.workers, t],
  )

  const unpinDay = useCallback(
    (day: number) => {
      commit(msg('history.released', { day }), (current) => ({
        ...current,
        pins: current.pins.filter((p) => p.day !== day),
      }))
    },
    [commit],
  )

  const addWorker = useCallback(() => {
    commit(msg('history.workerAdded'), (current) => {
      const used = new Set(current.workers.map((w) => w.color))
      const color = WORKER_COLORS.find((c) => !used.has(c)) ?? WORKER_COLORS[current.workers.length % WORKER_COLORS.length]
      const worker: Worker = {
        id: nextId(),
        name: t('worker.defaultName', { n: current.workers.length + 1 }),
        color,
        include: true,
        daysOff: [],
        fixedCount: null,
        fixedDates: [],
        weekendQuota: null,
        thuQuota: null,
        blockedWeekend: false,
        wantsWednesday: false,
      }
      return { ...current, workers: [...current.workers, worker] }
    })
  }, [commit, t])

  const removeWorker = useCallback(
    (workerId: string) => {
      commit(msg('history.workerRemoved'), (current) => ({
        ...current,
        workers: current.workers.filter((w) => w.id !== workerId),
        pins: current.pins.filter((p) => p.workerId !== workerId),
      }))
    },
    [commit],
  )

  const savePreset = useCallback(
    (name: string): Preset => {
      const preset: Preset = {
        id: nextId(),
        name: name.trim() || t('presets.untitled'),
        savedAt: Date.now(),
        state,
      }
      setPresets((prev) => {
        const next = [preset, ...prev].slice(0, 24)
        writePresets(next)
        return next
      })
      return preset
    },
    [state, t],
  )

  const loadPreset = useCallback(
    (preset: Preset) => {
      commit(msg('history.loadedPreset', { name: preset.name }), () => preset.state)
    },
    [commit],
  )

  const deletePreset = useCallback((id: string) => {
    setPresets((prev) => {
      const next = prev.filter((p) => p.id !== id)
      writePresets(next)
      return next
    })
  }, [])

  const loadScenario = useCallback(
    (id: ScenarioId) => {
      commit(msg('history.loadedScenario'), (current) => scenario(id, current))
    },
    [commit],
  )

  const clearPins = useCallback(() => {
    commit(msg('history.pinsCleared'), (current) => ({ ...current, pins: [] }))
  }, [commit])

  return {
    state,
    result,
    history: doc.history,
    pointer: doc.pointer,
    presets,
    canUndo: doc.pointer > 0,
    canRedo: doc.pointer < doc.history.length - 1,
    commit,
    updateSettings,
    updateWorker,
    shiftMonth,
    setMonth,
    reroll,
    pinDay,
    unpinDay,
    addWorker,
    removeWorker,
    savePreset,
    loadPreset,
    deletePreset,
    loadScenario,
    clearPins,
    undo,
    redo,
    goto,
    reset,
  }
}

let seq = 1
function nextId(): string {
  seq += 1
  return `e${Date.now().toString(36)}${seq}`
}

export type Workbench = ReturnType<typeof useWorkbench>
