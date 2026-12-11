import { useCallback, useEffect, useMemo, useState } from 'react'
import { solve, type SolveResult } from '../lib/scheduler'
import { defaultState, MONTH_NAMES, WORKER_COLORS, type WorkbenchState, type Worker } from '../lib/model'
import { scenario, type ScenarioId } from '../lib/scenarios'

export interface HistoryEntry {
  id: string
  label: string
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
    return parsed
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

export function timeLabel(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function useWorkbench() {
  const [doc, setDoc] = useState<Doc>(() => ({
    history: [{ id: 'init', label: 'Session opened', at: Date.now(), state: loadSession() }],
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
    (label: string, updater: (current: WorkbenchState) => WorkbenchState, coalesceKey?: string) => {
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

  const reset = useCallback((next: WorkbenchState, label: string) => {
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
    (patch: Partial<WorkbenchState['settings']>, label: string, coalesceKey?: string) => {
      commit(
        label,
        (current) => ({ ...current, settings: { ...current.settings, ...patch } }),
        coalesceKey,
      )
    },
    [commit],
  )

  const updateWorker = useCallback(
    (workerId: string, patch: Partial<Worker>, label: string, coalesceKey?: string) => {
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
      commit('Month changed', (current) => {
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
      commit('Month changed', (current) => ({
        ...current,
        settings: { ...current.settings, year, month, holidays: [] },
        pins: [],
      }))
    },
    [commit],
  )

  const reroll = useCallback(() => {
    commit('Rerolled seed', (current) => ({
      ...current,
      settings: { ...current.settings, seed: Math.floor(Math.random() * 900000) + 100000 },
    }))
  }, [commit])

  const pinDay = useCallback(
    (day: number, workerId: string | null) => {
      const worker = workerId ? state.workers.find((w) => w.id === workerId) : null
      commit(
        workerId ? `Day ${day} pinned to ${worker?.name ?? 'worker'}` : `Day ${day} kept open`,
        (current) => ({
          ...current,
          pins: [...current.pins.filter((p) => p.day !== day), { day, workerId }],
        }),
      )
    },
    [commit, state.workers],
  )

  const unpinDay = useCallback(
    (day: number) => {
      commit(`Day ${day} released`, (current) => ({
        ...current,
        pins: current.pins.filter((p) => p.day !== day),
      }))
    },
    [commit],
  )

  const addWorker = useCallback(() => {
    commit('Worker added', (current) => {
      const used = new Set(current.workers.map((w) => w.color))
      const color = WORKER_COLORS.find((c) => !used.has(c)) ?? WORKER_COLORS[current.workers.length % WORKER_COLORS.length]
      const worker: Worker = {
        id: nextId(),
        name: `Worker ${current.workers.length + 1}`,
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
  }, [commit])

  const removeWorker = useCallback(
    (workerId: string) => {
      commit('Worker removed', (current) => ({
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
        name: name.trim() || 'Untitled preset',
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
    [state],
  )

  const loadPreset = useCallback(
    (preset: Preset) => {
      commit(`Loaded preset "${preset.name}"`, () => preset.state)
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
      commit('Loaded scenario', (current) => scenario(id, current))
    },
    [commit],
  )

  const clearPins = useCallback(() => {
    commit('Pins cleared', (current) => ({ ...current, pins: [] }))
  }, [commit])

  const monthLabel = `${MONTH_NAMES[state.settings.month - 1]} ${state.settings.year}`

  return {
    state,
    result,
    history: doc.history,
    pointer: doc.pointer,
    monthLabel,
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
export type { SolveResult }
