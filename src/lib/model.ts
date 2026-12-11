export interface Worker {
  id: string
  name: string
  color: string
  include: boolean
  /** Hard exclusions, day numbers of the month. */
  daysOff: number[]
  /** Exact number of working days; null = flexible. */
  fixedCount: number | null
  /** Mandatory dates, day numbers of the month. */
  fixedDates: number[]
  /** Exact weekend days (column F); null = auto. */
  weekendQuota: number | null
  /** Exact Thursday days (column G); null = auto. */
  thuQuota: number | null
  /** Column H: blocked weekend (Thursday drags Saturday + Wednesday). */
  blockedWeekend: boolean
  /** Column I: wants exactly one Wednesday. */
  wantsWednesday: boolean
}

export type GapMode = 2 | 3 | 4

/** Two workers who must not share the same weekend (Friday + Saturday of one week). */
export interface PairRule {
  a: string
  b: string
}

export interface MonthSettings {
  year: number
  month: number
  /** Promoted days (dd numbers). Fri/Sat stay weekend regardless. */
  holidays: number[]
  /** Minimum rest days between a worker's shifts (3 = the spec default). */
  gap: GapMode
  seed: number
  /** Weekend separations, added by plain-language rules. */
  pairs: PairRule[]
}

export interface Pin {
  day: number
  /** null keeps the day deliberately open. */
  workerId: string | null
}

export interface WorkbenchState {
  settings: MonthSettings
  workers: Worker[]
  /** Manual assignments that survive re-solves. */
  pins: Pin[]
}

export const WORKER_COLORS = [
  '#2C6B4E',
  '#9C4A2A',
  '#3A5B9E',
  '#8A6A18',
  '#7A3A5E',
  '#2C6B74',
  '#A34A3E',
  '#4E6B25',
  '#5E4A8C',
  '#8A5A2B',
]

let idCounter = 0
export function newWorkerId(): string {
  idCounter += 1
  return `w${Date.now().toString(36)}${idCounter}`
}

export function makeWorker(name: string, index: number): Worker {
  return {
    id: newWorkerId(),
    name,
    color: WORKER_COLORS[index % WORKER_COLORS.length],
    include: true,
    daysOff: [],
    fixedCount: null,
    fixedDates: [],
    weekendQuota: null,
    thuQuota: null,
    blockedWeekend: false,
    wantsWednesday: false,
  }
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function defaultState(): WorkbenchState {
  const now = new Date()
  const names = ['Karim', 'Yacine', 'Nadia', 'Sami', 'Leïla', 'Daniela']
  return {
    settings: {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      holidays: [],
      gap: 3,
      seed: 20261211,
      pairs: [],
    },
    workers: names.map((name, i) => makeWorker(name, i)),
    pins: [],
  }
}
