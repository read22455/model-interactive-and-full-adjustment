import { makeWorker, type WorkbenchState, type Worker } from './model'

function build(name: string, index: number, patch: Partial<Worker>): Worker {
  return { ...makeWorker(name, index), ...patch }
}

/** Built-in scenarios, rebuilt fresh so ids never collide. */
export const SCENARIO_IDS = ['clinic', 'retail', 'cafe'] as const
export type ScenarioId = (typeof SCENARIO_IDS)[number]

export function scenario(id: ScenarioId, base: WorkbenchState): WorkbenchState {
  const names = ['Karim', 'Yacine', 'Nadia', 'Sami', 'Leïla', 'Daniela', 'Gus', 'Hana']
  const withNames = (patches: Partial<Worker>[]) =>
    names.slice(0, patches.length).map((n, i) => build(n, i, patches[i]))

  if (id === 'clinic') {
    return {
      ...base,
      workers: withNames([
        { blockedWeekend: true },
        { daysOff: [3, 4, 5] },
        { wantsWednesday: true },
        { daysOff: [17, 18] },
        { fixedCount: 4 },
        { fixedDates: [14] },
      ]),
    }
  }
  if (id === 'retail') {
    return {
      ...base,
      workers: withNames([
        { blockedWeekend: true },
        { fixedDates: [6] },
        { fixedCount: 5 },
        { daysOff: [1, 2] },
        { wantsWednesday: true },
        { daysOff: [21] },
        {},
        { daysOff: [10, 11, 12] },
      ]),
    }
  }
  return {
    ...base,
    workers: withNames([
      { fixedDates: [2, 16] },
      { daysOff: [8, 9] },
      {},
      {},
      { daysOff: [15] },
    ]),
  }
}
