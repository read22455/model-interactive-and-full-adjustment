import {
  buildMonth,
  DOW_FRIDAY,
  DOW_THURSDAY,
  DOW_WEDNESDAY,
  type Category,
  type DayInfo,
} from './month'
import type { MonthSettings, PairRule, Pin, Worker } from './model'
import type { MsgKey, Params } from './i18n'

export interface WorkerStats {
  workerId: string
  days: number[]
  weekend: number
  thursday: number
  wednesday: number
  other: number
  total: number
  /** Smallest number of rest days between two consecutive shifts (null if fewer than 2). */
  minRest: number | null
  targets: WorkerTarget
}

export interface WorkerTarget {
  total: number
  totalExact: boolean
  weekend: number
  weekendExact: boolean
  thursday: number
  thursdayExact: boolean
}

export interface Warning {
  code: string
  severity: 'error' | 'warn' | 'info'
  /** Catalog key for the sentence the manager reads. */
  key: MsgKey
  params?: Params
  /** Catalog key for the one change that clears this warning. */
  remedyKey: MsgKey
  day?: number
  workerId?: string
}

export interface BlockInfo {
  workerId: string
  thursday: number
  saturday: number | null
  wednesday: number | null
  complete: boolean
}

export interface SolveResult {
  days: DayInfo[]
  assignment: (string | null)[]
  stats: WorkerStats[]
  warnings: Warning[]
  blocks: BlockInfo[]
  coverage: { assigned: number; total: number }
  spread: { weekend: number; thursday: number; total: number }
  spacingCost: number
}

interface Ctx {
  days: DayInfo[]
  workers: Worker[]
  byId: Map<string, Worker>
  assign: (string | null)[]
  hardLock: boolean[]
  blockLock: boolean[]
  rest: number
  rng: () => number
  warnings: Warning[]
  /** Weekend separations from plain-language rules. */
  pairs: PairRule[]
  /** Week row per day, Monday-first, so Friday and Saturday of one weekend match. */
  weekSlot: number[]
}

function weekSlots(year: number, month: number, total: number): number[] {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const offset = (firstDow + 6) % 7
  return Array.from({ length: total }, (_, i) => Math.floor((i + offset) / 7))
}

function partnersOf(pairs: PairRule[], workerId: string): string[] {
  const out: string[] = []
  for (const p of pairs) {
    if (p.a === workerId) out.push(p.b)
    else if (p.b === workerId) out.push(p.a)
  }
  return out
}

/** True when handing `day` to this worker puts them on a weekend with a separated partner. */
function pairBlocked(ctx: Ctx, workerId: string, day: number, ignoreDay?: number): boolean {
  if (ctx.pairs.length === 0) return false
  if (catOf(ctx, day) !== 'weekend') return false
  const partners = partnersOf(ctx.pairs, workerId)
  if (partners.length === 0) return false
  const slot = ctx.weekSlot[day - 1]
  for (const pid of partners) {
    for (const d of daysOf(ctx, pid)) {
      if (d === day || d === ignoreDay) continue
      if (ctx.weekSlot[d - 1] !== slot) continue
      if (catOf(ctx, d) === 'weekend') return true
    }
  }
  return false
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Every warning names the one change that clears it. */
const REMEDY_BY_CODE: Record<string, MsgKey> = {
  'holiday-out-of-range': 'remedy.holidayOutOfRange',
  'no-workers': 'remedy.noWorkers',
  'excluded-fixed': 'remedy.excludedFixed',
  'fixed-on-dayoff': 'remedy.fixedOnDayOff',
  'fixed-duplicate': 'remedy.fixedDuplicate',
  'count-impossible': 'remedy.countImpossible',
  'count-gap-impossible': 'remedy.countGapImpossible',
  'worker-full-off': 'remedy.workerFullOff',
  'pin-displaced': 'remedy.pinDisplaced',
  'block-unavailable': 'remedy.blockUnavailable',
  'block-incomplete': 'remedy.blockIncomplete',
  'thu-quota-unmet': 'remedy.thuQuotaUnmet',
  'weekend-quota-unmet': 'remedy.weekendQuotaUnmet',
  uncovered: 'remedy.uncovered',
  'gap-relaxed': 'remedy.gapRelaxed',
  'wednesday-unmet': 'remedy.wednesdayUnmet',
  'fixed-restored': 'remedy.fixedRestored',
  'total-spread': 'remedy.totalSpread',
  'count-unmet': 'remedy.countUnmet',
  'gap-broken': 'remedy.gapBroken',
  'wednesday-extra': 'remedy.wednesdayExtra',
  'block-missing': 'remedy.blockMissing',
  'weekend-spread': 'remedy.weekendSpread',
  'thursday-spread': 'remedy.thursdaySpread',
  'pair-same-weekend': 'remedy.pairSameWeekend',
  'pair-worker-missing': 'remedy.pairWorkerMissing',
}

const DEFAULT_REMEDY: MsgKey = 'remedy.default'

type WarningDraft = Omit<Warning, 'remedyKey'> & { remedyKey?: MsgKey }

function warn(ctx: Ctx, w: WarningDraft) {
  const key = `${w.code}|${w.day ?? ''}|${w.workerId ?? ''}`
  if (ctx.warnings.some((x) => `${x.code}|${x.day ?? ''}|${x.workerId ?? ''}` === key)) return
  ctx.warnings.push({ ...w, remedyKey: w.remedyKey ?? REMEDY_BY_CODE[w.code] ?? DEFAULT_REMEDY })
}

function restBetween(a: number, b: number): number {
  return Math.abs(a - b) - 1
}

function daysOf(ctx: Ctx, workerId: string): number[] {
  const out: number[] = []
  for (let d = 1; d <= ctx.days.length; d++) if (ctx.assign[d - 1] === workerId) out.push(d)
  return out
}

function nearestRest(ctx: Ctx, workerId: string, day: number, ignore?: number): number | null {
  let best: number | null = null
  for (const d of daysOf(ctx, workerId)) {
    if (d === day || d === ignore) continue
    const r = restBetween(d, day)
    if (best === null || r < best) best = r
  }
  return best
}

function gapOk(ctx: Ctx, workerId: string, day: number, minRest: number, ignore?: number): boolean {
  const r = nearestRest(ctx, workerId, day, ignore)
  return r === null || r >= minRest
}

function spacingPenalty(rest: number): number {
  return 1 / Math.pow(rest + 0.5, 2)
}

function workerSpacingCost(ctx: Ctx, workerId: string): number {
  const days = daysOf(ctx, workerId)
  let cost = 0
  for (let i = 1; i < days.length; i++) cost += spacingPenalty(days[i] - days[i - 1] - 1)
  return cost
}

function totalSpacingCost(ctx: Ctx): number {
  return ctx.workers.reduce((sum, w) => sum + workerSpacingCost(ctx, w.id), 0)
}

function catOf(ctx: Ctx, day: number): Category {
  return ctx.days[day - 1].category
}

function isMovable(ctx: Ctx, day: number): boolean {
  return !ctx.hardLock[day - 1] && !ctx.blockLock[day - 1]
}

function spreadOf(values: number[]): number {
  if (values.length < 2) return 0
  return Math.max(...values) - Math.min(...values)
}

// ---- solve --------------------------------------------------------------

export function solve(settings: MonthSettings, workers: Worker[], pins: Pin[]): SolveResult {
  const allDays = buildMonth(settings.year, settings.month, settings.holidays)
  const included = workers.filter((w) => w.include)
  const ctx: Ctx = {
    days: allDays,
    workers: included,
    byId: new Map(included.map((w) => [w.id, w])),
    assign: new Array<string | null>(allDays.length).fill(null),
    hardLock: new Array<boolean>(allDays.length).fill(false),
    blockLock: new Array<boolean>(allDays.length).fill(false),
    rest: settings.gap,
    rng: mulberry32(settings.seed),
    warnings: [],
    pairs: settings.pairs ?? [],
    weekSlot: weekSlots(settings.year, settings.month, allDays.length),
  }

  validate(ctx, settings, workers)
  const thursdays = allDays.filter((d) => d.dow === DOW_THURSDAY).map((d) => d.day)
  const weekends = allDays.filter((d) => d.category === 'weekend').map((d) => d.day)
  const wednesdays = allDays.filter((d) => d.dow === DOW_WEDNESDAY).map((d) => d.day)

  assignPins(ctx, pins)
  assignFixedDates(ctx)
  const blocks = planBlocks(ctx, thursdays)
  applyQuotas(ctx, weekends, thursdays, blocks)
  const targets = computeTargets(ctx, weekends, thursdays)
  fillDays(ctx, targets, wednesdays)
  fillRelaxed(ctx, targets)
  repairFairness(ctx, targets, 'weekend')
  repairFairness(ctx, targets, 'thursday')
  // Spec rule 8: the Wednesday post-pass runs after fairness balancing, twice,
  // with the spacing optimizer in between.
  balanceTotals(ctx, targets)
  wednesdayPostPass(ctx, targets)
  optimizeSpacing(ctx)
  wednesdayPostPass(ctx, targets)
  balanceTotals(ctx, targets)
  balanceTotals(ctx, targets)
  verifyFixedDates(ctx, workers)
  verifyPairs(ctx)
  const stats = buildStats(ctx, targets, blocks)
  finalizeWarnings(ctx, stats, blocks)

  const assigned = ctx.assign.filter((a) => a !== null).length
  const flexible = stats.filter((s) => !s.targets.totalExact)
  const flexWeekend = stats.filter((s) => !s.targets.weekendExact)
  const flexThursday = stats.filter((s) => !s.targets.thursdayExact)
  return {
    days: allDays,
    assignment: ctx.assign,
    stats,
    warnings: ctx.warnings,
    blocks,
    coverage: { assigned, total: allDays.length },
    spread: {
      weekend: spreadOf(flexWeekend.map((s) => s.weekend)),
      thursday: spreadOf(flexThursday.map((s) => s.thursday)),
      total: spreadOf(flexible.map((s) => s.total)),
    },
    spacingCost: totalSpacingCost(ctx),
  }
}

// ---- validation ---------------------------------------------------------

function validate(ctx: Ctx, settings: MonthSettings, workers: Worker[]) {
  const total = ctx.days.length
  const fixedSeen = new Map<number, string>()
  for (const h of settings.holidays) {
    if (h < 1 || h > total) {
      warn(ctx, {
        code: 'holiday-out-of-range',
        severity: 'info',
        key: 'warn.holidayOutOfRange',
        params: { day: h },
      })
    }
  }
  if (ctx.workers.length === 0) {
    warn(ctx, {
      code: 'no-workers',
      severity: 'error',
      key: 'warn.noWorkers',
    })
  }
  for (const w of workers) {
    if (!w.include) {
      if (w.fixedDates.length > 0) {
        warn(ctx, {
          code: 'excluded-fixed',
          severity: 'info',
          workerId: w.id,
          key: 'warn.excludedFixed',
          params: { name: w.name },
        })
      }
      continue
    }
    const off = new Set(w.daysOff)
    for (const d of w.fixedDates) {
      if (off.has(d)) {
        warn(ctx, {
          code: 'fixed-on-dayoff',
          severity: 'error',
          day: d,
          workerId: w.id,
          key: 'warn.fixedOnDayOff',
          params: { name: w.name, day: d },
        })
      }
      const holder = fixedSeen.get(d)
      if (holder !== undefined) {
        const other = ctx.byId.get(holder)
        warn(ctx, {
          code: 'fixed-duplicate',
          severity: 'error',
          day: d,
          workerId: w.id,
          key: 'warn.fixedDuplicate',
          params: { day: d, other: other?.name ?? '—', name: w.name },
        })
      } else {
        fixedSeen.set(d, w.id)
      }
    }
    if (w.fixedCount !== null && w.fixedCount > total - w.daysOff.length) {
      warn(ctx, {
        code: 'count-impossible',
        severity: 'error',
        workerId: w.id,
        key: 'warn.countImpossible',
        params: { name: w.name, count: w.fixedCount, off: w.daysOff.length, total },
      })
    }
    if (w.fixedCount !== null) {
      const maxShifts = Math.floor((total - 1) / (ctx.rest + 1)) + 1 + (w.blockedWeekend ? 2 : 0)
      if (w.fixedCount > maxShifts) {
        warn(ctx, {
          code: 'count-gap-impossible',
          severity: 'error',
          workerId: w.id,
          key: 'warn.countGapImpossible',
          params: { name: w.name, count: w.fixedCount, rest: ctx.rest, max: maxShifts },
        })
      }
    }
    if (w.daysOff.length >= total) {
      warn(ctx, {
        code: 'worker-full-off',
        severity: 'error',
        workerId: w.id,
        key: 'warn.workerFullOff',
        params: { name: w.name },
      })
    }
  }
}

// ---- assignment steps ---------------------------------------------------

function assignPins(ctx: Ctx, pins: Pin[]) {
  for (const pin of pins) {
    if (pin.day < 1 || pin.day > ctx.days.length) continue
    if (pin.workerId === null) {
      ctx.assign[pin.day - 1] = null
      ctx.hardLock[pin.day - 1] = true
      continue
    }
    const w = ctx.byId.get(pin.workerId)
    if (!w) continue
    const current = ctx.assign[pin.day - 1]
    if (current !== null) {
      const prev = ctx.byId.get(current)
      if (prev) {
        warn(ctx, {
          code: 'pin-displaced',
          severity: 'warn',
          day: pin.day,
          workerId: pin.workerId,
          key: 'warn.pinDisplaced',
          params: { day: pin.day, name: prev.name },
        })
      }
    }
    ctx.assign[pin.day - 1] = pin.workerId
    ctx.hardLock[pin.day - 1] = true
  }
}

function assignFixedDates(ctx: Ctx) {
  for (const w of ctx.workers) {
    for (const d of w.fixedDates) {
      if (d < 1 || d > ctx.days.length) continue
      if (ctx.assign[d - 1] !== null) continue
      ctx.assign[d - 1] = w.id
      ctx.hardLock[d - 1] = true
    }
  }
}

function planBlocks(ctx: Ctx, thursdays: number[]): BlockInfo[] {
  const blocks: BlockInfo[] = []
  const yWorkers = ctx.workers.filter((w) => w.blockedWeekend)
  if (yWorkers.length === 0) return blocks

  // Fixed Thursdays of blocked-weekend workers drag their Saturday/Wednesday along.
  for (const w of yWorkers) {
    for (const d of w.fixedDates) {
      if (d < 1 || d > ctx.days.length) continue
      if (ctx.days[d - 1].dow !== DOW_THURSDAY) continue
      blocks.push(placeBlock(ctx, w, d))
    }
  }

  const usedThu = new Set(blocks.map((b) => b.thursday))
  const freeThursdays = thursdays.filter((d) => ctx.assign[d - 1] === null && !usedThu.has(d))
  let cursor = 0
  for (const w of yWorkers) {
    if (blocks.some((b) => b.workerId === w.id)) continue
    while (cursor < freeThursdays.length) {
      const d = freeThursdays[cursor]
      cursor += 1
      if (ctx.assign[d - 1] !== null) continue
      if (!blockPlacementOk(ctx, w, d)) continue
      const block = placeBlock(ctx, w, d)
      blocks.push(block)
      break
    }
    if (!blocks.some((b) => b.workerId === w.id)) {
      warn(ctx, {
        code: 'block-unavailable',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.blockUnavailable',
        params: { name: w.name },
      })
    }
  }
  return blocks
}

function blockPlacementOk(ctx: Ctx, w: Worker, thursday: number): boolean {
  const total = ctx.days.length
  const sat = thursday + 2
  const wed = thursday + 6
  const trio: number[] = [thursday]
  if (sat <= total) {
    if (ctx.days[sat - 1].category !== 'weekend') return false
    if (ctx.assign[sat - 1] !== null || w.daysOff.includes(sat)) return false
    trio.push(sat)
  }
  if (wed <= total) {
    // The block's third day must be an ordinary Wednesday; a holiday Wednesday counts as a weekend day.
    if (ctx.days[wed - 1].dow !== DOW_WEDNESDAY || ctx.days[wed - 1].category !== 'other') return false
    if (ctx.assign[wed - 1] !== null || w.daysOff.includes(wed)) return false
    trio.push(wed)
  }
  for (const d of trio) {
    if (!gapOk(ctx, w.id, d, ctx.rest)) return false
  }
  return true
}

function placeBlock(ctx: Ctx, w: Worker, thursday: number): BlockInfo {
  const total = ctx.days.length
  const sat = thursday + 2
  const wed = thursday + 6
  ctx.assign[thursday - 1] = w.id
  ctx.hardLock[thursday - 1] = true
  ctx.blockLock[thursday - 1] = true
  let saturday: number | null = null
  let wednesday: number | null = null
  let complete = true

  if (sat <= total && ctx.days[sat - 1].category === 'weekend') {
    if (ctx.assign[sat - 1] === null && !w.daysOff.includes(sat)) {
      ctx.assign[sat - 1] = w.id
      ctx.hardLock[sat - 1] = true
      ctx.blockLock[sat - 1] = true
      saturday = sat
    } else {
      complete = false
      warn(ctx, {
        code: 'block-incomplete',
        severity: 'warn',
        day: sat,
        workerId: w.id,
        key: 'warn.blockMissingSatTaken',
        params: { name: w.name, thu: thursday, sat },
      })
    }
  } else if (sat <= total) {
    complete = false
    warn(ctx, {
      code: 'block-incomplete',
      severity: 'warn',
      day: sat,
      workerId: w.id,
      key: 'warn.blockMissingSatNotWeekend',
      params: { name: w.name, thu: thursday, sat },
    })
  }

  if (wed <= total) {
    const wedDay = ctx.days[wed - 1]
    if (wedDay.dow === DOW_WEDNESDAY && wedDay.category === 'other' && ctx.assign[wed - 1] === null && !w.daysOff.includes(wed)) {
      ctx.assign[wed - 1] = w.id
      ctx.hardLock[wed - 1] = true
      ctx.blockLock[wed - 1] = true
      wednesday = wed
    } else {
      complete = false
      warn(ctx, {
        code: 'block-incomplete',
        severity: 'warn',
        day: wed,
        workerId: w.id,
        key: 'warn.blockMissingWed',
        params: {
          name: w.name,
          thu: thursday,
          wed,
          reason: wedDay.category !== 'other' ? 'holiday' : 'taken',
        },
      })
    }
  }
  return { workerId: w.id, thursday, saturday, wednesday, complete }
}

function applyQuotas(ctx: Ctx, weekends: number[], thursdays: number[], blocks: BlockInfo[]) {
  const blockThursdays = new Set(blocks.map((b) => b.thursday))
  const blockWednesdays = new Set(blocks.map((b) => b.wednesday).filter((d): d is number => d !== null))

  // Thursday quotas, exact; blocked-weekend workers already hold theirs via blocks.
  for (const w of ctx.workers) {
    if (w.thuQuota === null || w.blockedWeekend) continue
    let placed = 0
    const free = thursdays.filter((d) => ctx.assign[d - 1] === null && !w.daysOff.includes(d))
    while (placed < w.thuQuota && free.length > 0) {
      // Prefer the Thursday that is farthest from this worker's other shifts.
      let best = -1
      let bestRest = -1
      for (const d of free) {
        if (!gapOk(ctx, w.id, d, ctx.rest)) continue
        const r = nearestRest(ctx, w.id, d) ?? 99
        if (r > bestRest) {
          bestRest = r
          best = d
        }
      }
      if (best === -1) break
      ctx.assign[best - 1] = w.id
      ctx.hardLock[best - 1] = true
      free.splice(free.indexOf(best), 1)
      placed += 1
    }
    if (placed < w.thuQuota) {
      warn(ctx, {
        code: 'thu-quota-unmet',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.thuQuotaUnmet',
        params: { name: w.name, quota: w.thuQuota, placed },
      })
    }
  }

  // Balance the remaining Thursdays across flexible workers before general
  // filling, so no worker is left short by a late conflict.
  const flexThu = ctx.workers.filter((w) => w.thuQuota === null && !w.blockedWeekend)
  if (flexThu.length > 0) {
    const base = Math.floor(thursdays.length / flexThu.length)
    const rem = thursdays.length % flexThu.length
    const cap = new Map<string, number>()
    flexThu.forEach((w, i) => cap.set(w.id, base + (i >= flexThu.length - rem ? 1 : 0)))
    const thuCount = (w: Worker) =>
      daysOf(ctx, w.id).filter((d) => ctx.days[d - 1].dow === DOW_THURSDAY).length
    for (const d of thursdays) {
      if (ctx.assign[d - 1] !== null) continue
      let best: Worker | null = null
      let bestScore = -Infinity
      for (const w of flexThu) {
        if (w.daysOff.includes(d)) continue
        const count = thuCount(w)
        const room = (cap.get(w.id) ?? 0) - count
        if (room <= 0) continue
        if (!gapOk(ctx, w.id, d, ctx.rest)) continue
        const rest = nearestRest(ctx, w.id, d) ?? 99
        const score = room * 10 + rest + ctx.rng() * 0.4
        if (score > bestScore) {
          bestScore = score
          best = w
        }
      }
      if (best) ctx.assign[d - 1] = best.id
    }
  }

  // Weekend quotas, exact.
  for (const w of ctx.workers) {
    if (w.weekendQuota === null) continue
    let placed = 0
    const free = weekends.filter(
      (d) => ctx.assign[d - 1] === null && !w.daysOff.includes(d) && !blockWednesdays.has(d),
    )
    while (placed < w.weekendQuota && free.length > 0) {
      let best = -1
      let bestRest = -Infinity
      for (const d of free) {
        if (!gapOk(ctx, w.id, d, ctx.rest)) continue
        const r = nearestRest(ctx, w.id, d) ?? 99
        const score = r + ctx.rng() * 0.4
        if (score > bestRest) {
          bestRest = score
          best = d
        }
      }
      if (best === -1) break
      ctx.assign[best - 1] = w.id
      ctx.hardLock[best - 1] = true
      free.splice(free.indexOf(best), 1)
      placed += 1
    }
    if (placed < w.weekendQuota) {
      warn(ctx, {
        code: 'weekend-quota-unmet',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.weekendQuotaUnmet',
        params: { name: w.name, quota: w.weekendQuota, placed },
      })
    }
  }
  void blockThursdays
}

function computeTargets(ctx: Ctx, weekends: number[], thursdays: number[]): Map<string, WorkerTarget> {
  const targets = new Map<string, WorkerTarget>()
  const total = ctx.days.length
  const exact = ctx.workers.filter((w) => w.fixedCount !== null)
  const flexible = ctx.workers.filter((w) => w.fixedCount === null)
  const exactSum = exact.reduce((s, w) => s + (w.fixedCount ?? 0), 0)
  const remaining = Math.max(0, total - exactSum)

  const base = flexible.length > 0 ? Math.floor(remaining / flexible.length) : 0
  const rem = flexible.length > 0 ? remaining % flexible.length : 0
  const flexTotals = new Map<string, number>()
  flexible.forEach((w, i) => {
    flexTotals.set(w.id, base + (i >= flexible.length - rem ? 1 : 0))
  })
  // Respect per-worker capacity (days off).
  for (const w of flexible) {
    const cap = total - w.daysOff.length
    let v = flexTotals.get(w.id) ?? 0
    if (v > cap) {
      let excess = v - cap
      flexTotals.set(w.id, cap)
      for (const other of flexible) {
        if (excess <= 0) break
        if (other.id === w.id) continue
        const oc = total - other.daysOff.length
        const ov = flexTotals.get(other.id) ?? 0
        const room = Math.max(0, oc - ov)
        const give = Math.min(room, excess)
        flexTotals.set(other.id, ov + give)
        excess -= give
      }
    }
    void rem
  }

  const flexWeekend = ctx.workers.filter((w) => w.weekendQuota === null)
  const flexibleWeekendDays = weekends.length
  const wBase = flexWeekend.length > 0 ? Math.floor(flexibleWeekendDays / flexWeekend.length) : 0
  const wRem = flexWeekend.length > 0 ? flexibleWeekendDays % flexWeekend.length : 0
  const weekendTarget = new Map<string, number>()
  flexWeekend.forEach((w, i) => {
    weekendTarget.set(w.id, wBase + (i >= flexWeekend.length - wRem ? 1 : 0))
  })

  const flexThu = ctx.workers.filter((w) => w.thuQuota === null && !w.blockedWeekend)
  const tBase = flexThu.length > 0 ? Math.floor(thursdays.length / flexThu.length) : 0
  const tRem = flexThu.length > 0 ? thursdays.length % flexThu.length : 0
  const thuTarget = new Map<string, number>()
  flexThu.forEach((w, i) => {
    thuTarget.set(w.id, tBase + (i >= flexThu.length - tRem ? 1 : 0))
  })

  for (const w of ctx.workers) {
    const totalExact = w.fixedCount !== null
    const weekendExact = w.weekendQuota !== null
    const thursdayExact = w.thuQuota !== null || w.blockedWeekend
    targets.set(w.id, {
      total: totalExact ? (w.fixedCount ?? 0) : flexTotals.get(w.id) ?? 0,
      totalExact,
      weekend: weekendExact ? (w.weekendQuota ?? 0) : weekendTarget.get(w.id) ?? 0,
      weekendExact,
      thursday: thursdayExact ? (w.thuQuota ?? 0) : thuTarget.get(w.id) ?? 0,
      thursdayExact,
    })
  }
  return targets
}

function candidateEligible(
  ctx: Ctx,
  w: Worker,
  day: number,
  targets: Map<string, WorkerTarget>,
  ignoreGap: boolean,
): boolean {
  if (w.daysOff.includes(day)) return false
  if (pairBlocked(ctx, w.id, day)) return false
  const cat = catOf(ctx, day)
  if (cat === 'thursday' && w.blockedWeekend) {
    // A blocked-weekend worker only receives Thursdays as part of a block.
    return false
  }
  if (ctx.days[day - 1].dow === DOW_WEDNESDAY && w.wantsWednesday) {
    const hasWed = daysOf(ctx, w.id).some((d) => ctx.days[d - 1].dow === DOW_WEDNESDAY)
    if (hasWed) return false
  }
  if (!ignoreGap && !gapOk(ctx, w.id, day, ctx.rest)) return false
  const t = targets.get(w.id)
  if (t && t.totalExact && daysOf(ctx, w.id).length >= t.total) return false
  return true
}

function fillDays(ctx: Ctx, targets: Map<string, WorkerTarget>, wednesdays: number[]) {
  const total = ctx.days.length
  for (let day = 1; day <= total; day++) {
    if (ctx.assign[day - 1] !== null || ctx.hardLock[day - 1]) continue
    const candidates = ctx.workers.filter((w) => candidateEligible(ctx, w, day, targets, false))
    if (candidates.length === 0) continue
    const best = scoreCandidates(ctx, candidates, day, targets)
    if (best === null) continue
    ctx.assign[day - 1] = best
  }
  void wednesdays
}

function scoreCandidates(
  ctx: Ctx,
  candidates: Worker[],
  day: number,
  targets: Map<string, WorkerTarget>,
): string | null {
  const isWed = ctx.days[day - 1].dow === DOW_WEDNESDAY
  const fridayBefore = day - 5 >= 1 ? ctx.assign[day - 5 - 1] : null
  let bestId: string | null = null
  let bestScore = -Infinity
  for (const w of candidates) {
    const stats = daysOf(ctx, w.id)
    const cat = catOf(ctx, day)
    const t = targets.get(w.id)
    const catCount =
      cat === 'weekend'
        ? stats.filter((d) => ctx.days[d - 1].category === 'weekend').length
        : cat === 'thursday'
          ? stats.filter((d) => ctx.days[d - 1].dow === DOW_THURSDAY).length
          : stats.filter(
              (d) =>
                ctx.days[d - 1].category === 'other' &&
                ctx.days[d - 1].dow !== DOW_THURSDAY,
            ).length
    const desired = t
      ? cat === 'weekend'
        ? t.weekend
        : cat === 'thursday'
          ? t.thursday
          : null
      : null
    let score = 0
    const workerIndex = ctx.workers.findIndex((x) => x.id === w.id)
    if (workerIndex === (day - 1) % ctx.workers.length) score += 4
    if (desired !== null) score += (desired - catCount) * 10
    if (t) {
      score += (t.total - stats.length) * 3
      if (stats.length >= t.total) score -= t.totalExact ? 200 : 8
    }
    const r = nearestRest(ctx, w.id, day)
    score += Math.min(r ?? 6, 4) * 1.5
    if (isWed && fridayBefore === w.id) score += 7
    score += ctx.rng() * 0.9
    if (score > bestScore) {
      bestScore = score
      bestId = w.id
    }
  }
  return bestId
}

function fillRelaxed(ctx: Ctx, targets: Map<string, WorkerTarget>) {
  for (let day = 1; day <= ctx.days.length; day++) {
    if (ctx.assign[day - 1] !== null || ctx.hardLock[day - 1]) continue
    let candidates: Worker[] = []
    for (const w of ctx.workers) {
      if (!candidateEligible(ctx, w, day, targets, true)) continue
      if (w.blockedWeekend && catOf(ctx, day) === 'thursday') continue
      candidates.push(w)
    }
    if (candidates.length === 0) {
      // Last resort: relax the Wednesday-one-per-Y-worker rule too.
      candidates = ctx.workers.filter(
        (w) =>
          !w.daysOff.includes(day) &&
          !(w.blockedWeekend && catOf(ctx, day) === 'thursday') &&
          !pairBlocked(ctx, w.id, day),
      )
    }
    if (candidates.length === 0) {
      warn(ctx, {
        code: 'uncovered',
        severity: 'error',
        day,
        key: 'warn.uncovered',
        params: { day },
      })
      continue
    }
    const r = nearestRest(ctx, candidates[0].id, day)
    void r
    let pick = candidates[0]
    let pickRest = -2
    for (const w of candidates) {
      const nr = nearestRest(ctx, w.id, day)
      const score = (nr ?? 99) + ctx.rng() * 0.5 - daysOf(ctx, w.id).length * 0.15
      if (score > pickRest) {
        pickRest = score
        pick = w
      }
    }
    ctx.assign[day - 1] = pick.id
    const rest = nearestRest(ctx, pick.id, day, day)
    if (rest !== null && rest < ctx.rest) {
      warn(ctx, {
        code: 'gap-relaxed',
        severity: 'warn',
        day,
        workerId: pick.id,
        key: 'warn.gapRelaxed',
        params: { day, rest, name: ctx.byId.get(pick.id)?.name ?? '—', rule: ctx.rest },
      })
    }
  }
}

// ---- swaps --------------------------------------------------------------

interface SwapCheck {
  ok: boolean
  reason?: string
}

function swapAllowed(ctx: Ctx, dayA: number, dayB: number): SwapCheck {
  const a = ctx.assign[dayA - 1]
  const b = ctx.assign[dayB - 1]
  if (a === null || b === null) return { ok: false, reason: 'empty day' }
  if (a === b) return { ok: false, reason: 'same worker' }
  if (!isMovable(ctx, dayA) || !isMovable(ctx, dayB)) return { ok: false, reason: 'locked' }
  const wa = ctx.byId.get(a)
  const wb = ctx.byId.get(b)
  if (!wa || !wb) return { ok: false, reason: 'unknown worker' }
  if (wa.fixedDates.includes(dayA) || wb.fixedDates.includes(dayB)) return { ok: false, reason: 'fixed date' }
  if (wa.daysOff.includes(dayB) || wb.daysOff.includes(dayA)) return { ok: false, reason: 'day off' }
  if (!gapOk(ctx, a, dayB, ctx.rest, dayA)) return { ok: false, reason: 'gap' }
  if (!gapOk(ctx, b, dayA, ctx.rest, dayB)) return { ok: false, reason: 'gap' }
  if (wa.blockedWeekend && catOf(ctx, dayB) === 'thursday') return { ok: false, reason: 'blocked Thursday' }
  if (wb.blockedWeekend && catOf(ctx, dayA) === 'thursday') return { ok: false, reason: 'blocked Thursday' }
  if (pairBlocked(ctx, a, dayB, dayA)) return { ok: false, reason: 'weekend pair' }
  if (pairBlocked(ctx, b, dayA, dayB)) return { ok: false, reason: 'weekend pair' }
  return { ok: true }
}

function wednesdayCounts(ctx: Ctx): Map<string, number> {
  const counts = new Map<string, number>()
  for (const w of ctx.workers) counts.set(w.id, 0)
  for (let d = 1; d <= ctx.days.length; d++) {
    if (ctx.days[d - 1].dow !== DOW_WEDNESDAY) continue
    const id = ctx.assign[d - 1]
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

function wednesdayOutcomeValidity(ctx: Ctx): boolean {
  const counts = wednesdayCounts(ctx)
  for (const w of ctx.workers) {
    if (!w.wantsWednesday) continue
    const c = counts.get(w.id) ?? 0
    if (c > 1) return false
  }
  return true
}

function applySwap(ctx: Ctx, dayA: number, dayB: number) {
  const a = ctx.assign[dayA - 1]
  ctx.assign[dayA - 1] = ctx.assign[dayB - 1]
  ctx.assign[dayB - 1] = a
}

function trySwap(ctx: Ctx, dayA: number, dayB: number): boolean {
  const check = swapAllowed(ctx, dayA, dayB)
  if (!check.ok) return false
  const beforeWed = wednesdayCounts(ctx)
  applySwap(ctx, dayA, dayB)
  if (!wednesdayOutcomeValidity(ctx)) {
    applySwap(ctx, dayA, dayB)
    return false
  }
  // Refuse a swap that leaves a wants-Wednesday worker with none while they had one.
  const afterWed = wednesdayCounts(ctx)
  for (const w of ctx.workers) {
    if (!w.wantsWednesday) continue
    const before = beforeWed.get(w.id) ?? 0
    const after = afterWed.get(w.id) ?? 0
    if (before >= 1 && after < 1) {
      applySwap(ctx, dayA, dayB)
      return false
    }
  }
  return true
}

/** True when `toWorkerId` may take over `day` with no day coming back. */
function moveAllowed(ctx: Ctx, day: number, toWorkerId: string): boolean {
  const from = ctx.assign[day - 1]
  if (from === null || from === toWorkerId) return false
  if (!isMovable(ctx, day)) return false
  const fromW = ctx.byId.get(from)
  const toW = ctx.byId.get(toWorkerId)
  if (!fromW || !toW) return false
  if (fromW.fixedDates.includes(day)) return false
  if (toW.daysOff.includes(day)) return false
  if (!gapOk(ctx, toWorkerId, day, ctx.rest)) return false
  if (pairBlocked(ctx, toWorkerId, day)) return false
  const isWed = ctx.days[day - 1].dow === DOW_WEDNESDAY
  if (toW.blockedWeekend && catOf(ctx, day) === 'thursday') return false
  if (isWed && toW.wantsWednesday && daysOf(ctx, toW.id).some((d) => ctx.days[d - 1].dow === DOW_WEDNESDAY)) {
    return false
  }
  if (isWed && fromW.wantsWednesday) {
    const owned = daysOf(ctx, fromW.id).filter((d) => ctx.days[d - 1].dow === DOW_WEDNESDAY)
    if (owned.length <= 1) return false
  }
  return true
}

function repairFairness(ctx: Ctx, targets: Map<string, WorkerTarget>, cat: 'weekend' | 'thursday') {
  const pool = ctx.workers.filter((w) => {
    const t = targets.get(w.id)
    if (!t) return false
    if (cat === 'weekend') return !t.weekendExact
    return !t.thursdayExact
  })
  if (pool.length < 2) return
  const countFor = (w: Worker) =>
    daysOf(ctx, w.id).filter((d) =>
      cat === 'weekend' ? catOf(ctx, d) === 'weekend' : ctx.days[d - 1].dow === DOW_THURSDAY,
    ).length

  for (let iter = 0; iter < 60; iter++) {
    const sorted = [...pool].sort((a, b) => countFor(b) - countFor(a))
    const over = sorted[0]
    const under = sorted[sorted.length - 1]
    if (countFor(over) - countFor(under) <= 1) return
    const overDays = daysOf(ctx, over.id).filter((d) =>
      cat === 'weekend' ? catOf(ctx, d) === 'weekend' : ctx.days[d - 1].dow === DOW_THURSDAY,
    )
    const underOther = daysOf(ctx, under.id).filter((d) => {
      const info = ctx.days[d - 1]
      if (info.category !== 'other' || info.dow === DOW_THURSDAY) return false
      if (info.dow === DOW_WEDNESDAY && (cat === 'thursday' || under.wantsWednesday || over.wantsWednesday)) return false
      return isMovable(ctx, d)
    })
    let done = false
    for (const a of overDays) {
      for (const b of underOther) {
        if (trySwap(ctx, a, b)) {
          done = true
          break
        }
      }
      if (done) break
    }
    if (!done) {
      warn(ctx, {
        code: cat === 'weekend' ? 'weekend-spread' : 'thursday-spread',
        severity: 'warn',
        key: 'warn.spread',
        params: { cat: cat === 'weekend' ? 'weekend' : 'thursday', over: over.name, under: under.name },
      })
      return
    }
  }
}

function wednesdayPostPass(ctx: Ctx, targets: Map<string, WorkerTarget>) {
  const yWorkers = ctx.workers.filter((w) => w.wantsWednesday)
  const wednesdays = ctx.days.filter((d) => d.dow === DOW_WEDNESDAY).map((d) => d.day)

  const countWed = (w: Worker) =>
    daysOf(ctx, w.id).filter((d) => ctx.days[d - 1].dow === DOW_WEDNESDAY).length

  // 1. Unmet requests: a wants-Wednesday worker with none gets one.
  for (const y of yWorkers) {
    if (countWed(y) > 0) continue
    let placed = false
    for (const wd of wednesdays) {
      const holder = ctx.assign[wd - 1]
      if (!holder || holder === y.id) continue
      const holderWorker = ctx.byId.get(holder)
      if (holderWorker?.wantsWednesday) continue
      // A request outweighs category balance here; the spec ranks an unmet
      // Wednesday request above everything except a block.
      const yOther = daysOf(ctx, y.id).filter(
        (d) => ctx.days[d - 1].dow !== DOW_WEDNESDAY && isMovable(ctx, d),
      )
      for (const o of yOther) {
        // trySwap refuses to leave a Y worker without a Wednesday; this swap gives them one.
        if (trySwap(ctx, wd, o)) {
          placed = true
          break
        }
      }
      if (placed) break
    }
    if (!placed) {
      warn(ctx, {
        code: 'wednesday-unmet',
        severity: 'warn',
        workerId: y.id,
        key: 'warn.wednesdayUnmet',
        params: { name: y.name },
      })
    }
  }

  // 2. Extra Wednesdays for wants-Wednesday workers (they must hold exactly one).
  for (const y of yWorkers) {
    while (countWed(y) > 1) {
      let moved = false
      for (const wd of wednesdays) {
        if (ctx.assign[wd - 1] !== y.id) continue
        for (const other of ctx.workers) {
          if (other.id === y.id) continue
          if (other.wantsWednesday) continue
          const otherOther = daysOf(ctx, other.id).filter(
            (d) =>
              ctx.days[d - 1].dow !== DOW_WEDNESDAY &&
              ctx.days[d - 1].category === 'other' &&
              isMovable(ctx, d),
          )
          for (const o of otherOther) {
            if (trySwap(ctx, wd, o)) {
              moved = true
              break
            }
          }
          if (moved) break
        }
        if (moved) break
      }
      if (!moved) break
    }
  }

  // 3. Rule-3 misses: Wednesday to the worker who worked the Friday five days before.
  // Spacing is the tie-break: among the days that can move, take the best-spread one.
  for (const wd of wednesdays) {
    const fri = wd - 5
    if (fri < 1) continue
    if (ctx.days[fri - 1].dow !== DOW_FRIDAY) continue
    const target = ctx.assign[fri - 1]
    if (!target) continue
    const holder = ctx.assign[wd - 1]
    if (holder === target) continue
    const tw = ctx.byId.get(target)
    const hw = holder ? ctx.byId.get(holder) : null
    if (!tw || !hw) continue
    if (tw.wantsWednesday && countWed(tw) > 0) continue
    if (hw.wantsWednesday || hw.blockedWeekend) continue
    const twOther = daysOf(ctx, tw.id).filter(
      (d) =>
        ctx.days[d - 1].dow !== DOW_WEDNESDAY &&
        ctx.days[d - 1].category === 'other' &&
        isMovable(ctx, d),
    )
    let bestDay = -1
    let bestGain = 1e-9
    for (const o of twOther) {
      if (!swapAllowed(ctx, wd, o).ok) continue
      const before = workerSpacingCost(ctx, tw.id) + workerSpacingCost(ctx, hw.id)
      applySwap(ctx, wd, o)
      const after = workerSpacingCost(ctx, tw.id) + workerSpacingCost(ctx, hw.id)
      applySwap(ctx, wd, o)
      const gain = before - after
      if (gain > bestGain) {
        bestGain = gain
        bestDay = o
      }
    }
    const chosen = bestDay !== -1 ? bestDay : twOther.find((o) => swapAllowed(ctx, wd, o).ok)
    if (chosen !== undefined) trySwap(ctx, wd, chosen)
  }
  void targets
}

function balanceTotals(ctx: Ctx, targets: Map<string, WorkerTarget>) {
  const pool = ctx.workers.filter((w) => {
    const t = targets.get(w.id)
    return t && !t.totalExact
  })
  if (pool.length < 2) return
  const flexWeekend = pool.filter((w) => !targets.get(w.id)?.weekendExact)
  const flexThu = pool.filter((w) => !targets.get(w.id)?.thursdayExact)
  const countsFor = (ids: Worker[], cat: 'weekend' | 'thursday') =>
    ids.map(
      (w) =>
        daysOf(ctx, w.id).filter((d) =>
          cat === 'weekend' ? catOf(ctx, d) === 'weekend' : ctx.days[d - 1].dow === DOW_THURSDAY,
        ).length,
    )
  const spreadAfterOk = (weekendBefore: number, thuBefore: number) => {
    const weekendAfter = spreadOf(countsFor(flexWeekend, 'weekend'))
    const thuAfter = spreadOf(countsFor(flexThu, 'thursday'))
    return weekendAfter <= Math.max(1, weekendBefore) && thuAfter <= Math.max(1, thuBefore)
  }

  for (let iter = 0; iter < 40; iter++) {
    const sorted = [...pool].sort((a, b) => daysOf(ctx, b.id).length - daysOf(ctx, a.id).length)
    const over = sorted[0]
    const under = sorted[sorted.length - 1]
    if (daysOf(ctx, over.id).length - daysOf(ctx, under.id).length <= 1) return
    const weekendBefore = spreadOf(countsFor(flexWeekend, 'weekend'))
    const thuBefore = spreadOf(countsFor(flexThu, 'thursday'))
    const categoryCount = (w: Worker, cat: 'weekend' | 'thursday') => countsFor([w], cat)[0]
    // Move the category the over worker has most surplus in, so category balance survives.
    const candidates = daysOf(ctx, over.id)
      .filter((d) => isMovable(ctx, d) && ctx.days[d - 1].dow !== DOW_WEDNESDAY)
      .sort((a, b) => categorySurplus(b) - categorySurplus(a))
    function categorySurplus(day: number): number {
      if (catOf(ctx, day) === 'weekend') {
        return categoryCount(over, 'weekend') - categoryCount(under, 'weekend')
      }
      if (ctx.days[day - 1].dow === DOW_THURSDAY) {
        return categoryCount(over, 'thursday') - categoryCount(under, 'thursday')
      }
      return 0.5
    }
    let moved = false
    for (const a of candidates) {
      if (!moveAllowed(ctx, a, under.id)) continue
      const previous = ctx.assign[a - 1]
      ctx.assign[a - 1] = under.id
      if (!wednesdayOutcomeValidity(ctx) || !spreadAfterOk(weekendBefore, thuBefore)) {
        ctx.assign[a - 1] = previous
        continue
      }
      moved = true
      break
    }
    if (!moved) {
      moved = tryChainMove(ctx, over, under, () => spreadAfterOk(weekendBefore, thuBefore))
    }
    if (!moved) return
  }
}

/**
 * Three-way transfer: over hands a day to the lightest worker, who hands one
 * of their own days to a third worker. Covers gaps a direct transfer cannot.
 */
function tryChainMove(
  ctx: Ctx,
  over: Worker,
  under: Worker,
  spreadOk: () => boolean,
): boolean {
  const overDays = daysOf(ctx, over.id).filter(
    (d) => isMovable(ctx, d) && ctx.days[d - 1].dow !== DOW_WEDNESDAY,
  )
  const underDays = daysOf(ctx, under.id).filter(
    (d) => isMovable(ctx, d) && ctx.days[d - 1].dow !== DOW_WEDNESDAY,
  )
  for (const a of overDays) {
    for (const b of underDays) {
      const savedA = ctx.assign[a - 1]
      const savedB = ctx.assign[b - 1]
      if (savedA !== over.id || savedB !== under.id) continue
      // Free b so the under worker can accept a without breaking their gap.
      ctx.assign[b - 1] = null
      const canTake = moveAllowed(ctx, a, under.id)
      if (!canTake) {
        ctx.assign[b - 1] = savedB
        continue
      }
      ctx.assign[a - 1] = under.id
      ctx.assign[b - 1] = under.id
      let placed = false
      for (const third of ctx.workers) {
        if (third.id === over.id || third.id === under.id) continue
        if (!moveAllowed(ctx, b, third.id)) continue
        const beforeThird = ctx.assign[b - 1]
        ctx.assign[b - 1] = third.id
        if (wednesdayOutcomeValidity(ctx) && spreadOk()) {
          placed = true
          break
        }
        ctx.assign[b - 1] = beforeThird
      }
      if (placed) return true
      ctx.assign[a - 1] = savedA
      ctx.assign[b - 1] = savedB
    }
  }
  return false
}

function optimizeSpacing(ctx: Ctx) {
  const passes = 24
  for (let pass = 0; pass < passes; pass++) {
    let bestGain = 1e-9
    let bestA = -1
    let bestB = -1
    const before = totalSpacingCost(ctx)
    for (let i = 0; i < ctx.workers.length; i++) {
      for (let j = i + 1; j < ctx.workers.length; j++) {
        const wi = ctx.workers[i]
        const wj = ctx.workers[j]
        const daysI = daysOf(ctx, wi.id).filter((d) => isMovable(ctx, d))
        const daysJ = daysOf(ctx, wj.id).filter((d) => isMovable(ctx, d))
        for (const a of daysI) {
          for (const b of daysJ) {
            if (catOf(ctx, a) !== catOf(ctx, b)) continue
            const check = swapAllowed(ctx, a, b)
            if (!check.ok) continue
            const costA = workerSpacingCost(ctx, wi.id) + workerSpacingCost(ctx, wj.id)
            applySwap(ctx, a, b)
            const costB = workerSpacingCost(ctx, wi.id) + workerSpacingCost(ctx, wj.id)
            const gain = costA - costB
            if (gain > bestGain && wednesdayOutcomeValidity(ctx)) {
              bestGain = gain
              bestA = a
              bestB = b
            }
            applySwap(ctx, a, b)
          }
        }
      }
    }
    void before
    if (bestA === -1 || bestB === -1) return
    if (!trySwap(ctx, bestA, bestB)) return
  }
}

function verifyPairs(ctx: Ctx) {
  if (ctx.pairs.length === 0) return
  for (const p of ctx.pairs) {
    const a = ctx.byId.get(p.a)
    const b = ctx.byId.get(p.b)
    if (!a || !b) {
      warn(ctx, {
        code: 'pair-worker-missing',
        severity: 'warn',
        key: 'warn.pairWorkerMissing',
      })
      continue
    }
    const byWeek = new Map<number, { day: number; name: string }>()
    for (const [id, name] of [
      [a.id, a.name],
      [b.id, b.name],
    ] as const) {
      for (const d of daysOf(ctx, id)) {
        if (catOf(ctx, d) !== 'weekend') continue
        const slot = ctx.weekSlot[d - 1]
        const held = byWeek.get(slot)
        if (!held) {
          byWeek.set(slot, { day: d, name })
          continue
        }
        warn(ctx, {
          code: 'pair-same-weekend',
          severity: 'warn',
          day: d,
          workerId: id,
          key: 'warn.pairSameWeekend',
          params: { name, other: held.name, day: held.day },
        })
      }
    }
  }
}

function verifyFixedDates(ctx: Ctx, workers: Worker[]) {
  for (const w of workers) {
    if (!w.include) continue
    for (const d of w.fixedDates) {
      if (d < 1 || d > ctx.days.length) continue
      if (ctx.assign[d - 1] === w.id) continue
      const holder = ctx.assign[d - 1]
      ctx.assign[d - 1] = w.id
      ctx.hardLock[d - 1] = true
      warn(ctx, {
        code: 'fixed-restored',
        severity: 'warn',
        day: d,
        workerId: w.id,
        key: 'warn.fixedRestored',
        params: { day: d, name: w.name },
      })
      if (holder) void holder
    }
  }
}

function buildStats(ctx: Ctx, targets: Map<string, WorkerTarget>, blocks: BlockInfo[]): WorkerStats[] {
  return ctx.workers.map((w) => {
    const days = daysOf(ctx, w.id)
    const weekend = days.filter((d) => catOf(ctx, d) === 'weekend').length
    const thursday = days.filter((d) => ctx.days[d - 1].dow === DOW_THURSDAY).length
    const wednesday = days.filter((d) => ctx.days[d - 1].dow === DOW_WEDNESDAY).length
    const trios = blocks
      .filter((b) => b.workerId === w.id)
      .map(
        (b) =>
          new Set(
            [b.thursday, b.saturday, b.wednesday].filter((d): d is number => d !== null),
          ),
      )
    const inSameBlock = (a: number, b: number) => trios.some((t) => t.has(a) && t.has(b))
    let minRest: number | null = null
    for (let i = 1; i < days.length; i++) {
      if (inSameBlock(days[i - 1], days[i])) continue
      const r = days[i] - days[i - 1] - 1
      if (minRest === null || r < minRest) minRest = r
    }
    const t = targets.get(w.id) ?? {
      total: 0,
      totalExact: false,
      weekend: 0,
      weekendExact: false,
      thursday: 0,
      thursdayExact: false,
    }
    return {
      workerId: w.id,
      days,
      weekend,
      thursday,
      wednesday,
      other: days.length - weekend - thursday,
      total: days.length,
      minRest,
      targets: t,
    }
  })
}

function finalizeWarnings(ctx: Ctx, stats: WorkerStats[], blocks: BlockInfo[]) {
  const flex = stats.filter((s) => !s.targets.totalExact)
  if (spreadOf(flex.map((s) => s.total)) > 1) {
    const max = flex.reduce((a, b) => (b.total > a.total ? b : a))
    const min = flex.reduce((a, b) => (b.total < a.total ? b : a))
    warn(ctx, {
      code: 'total-spread',
      severity: 'warn',
      key: 'warn.totalSpread',
      params: {
        over: ctx.byId.get(max.workerId)?.name ?? '—',
        overCount: max.total,
        under: ctx.byId.get(min.workerId)?.name ?? '—',
        underCount: min.total,
      },
      workerId: max.workerId,
    })
  }
  for (const s of stats) {
    const w = ctx.byId.get(s.workerId)
    if (!w) continue
    if (s.targets.totalExact && s.total !== s.targets.total) {
      warn(ctx, {
        code: 'count-unmet',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.countUnmet',
        params: { name: w.name, target: s.targets.total, actual: s.total },
      })
    }
    if (s.targets.weekendExact && s.weekend !== s.targets.weekend) {
      warn(ctx, {
        code: 'weekend-quota-unmet',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.weekendTargetMissed',
        params: { name: w.name, target: s.targets.weekend, actual: s.weekend },
      })
    }
    if (s.minRest !== null && s.minRest < ctx.rest) {
      warn(ctx, {
        code: 'gap-broken',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.gapBroken',
        params: {
          name: w.name,
          gap: s.minRest === 0 ? 'consecutive' : 'spaced',
          rest: s.minRest,
          rule: ctx.rest,
        },
      })
    }
    if (s.wednesday > 1 && w.wantsWednesday) {
      warn(ctx, {
        code: 'wednesday-extra',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.wednesdayExtra',
        params: { name: w.name, count: s.wednesday },
      })
    }
  }
  const yWithThu = new Set(blocks.filter((b) => b.complete).map((b) => b.workerId))
  for (const w of ctx.workers) {
    if (!w.blockedWeekend) continue
    const thu = daysOf(ctx, w.id).filter((d) => ctx.days[d - 1].dow === DOW_THURSDAY)
    if (thu.length > 0 && !yWithThu.has(w.id)) {
      warn(ctx, {
        code: 'block-missing',
        severity: 'warn',
        workerId: w.id,
        key: 'warn.blockMissing',
        params: { name: w.name },
      })
    }
  }
}
