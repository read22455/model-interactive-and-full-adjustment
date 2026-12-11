import { solve } from '../src/lib/scheduler'
import { daysInMonth, defaultState, makeWorker, type MonthSettings, type Worker } from '../src/lib/model'
import { solveYearMonth, yearTotals, yearTSV } from '../src/lib/year'
import { applyRule, parseSentence } from '../src/lib/plainSpeak'
import type { SolveResult } from '../src/lib/scheduler'

const DOW_WED = 3
const DOW_THU = 4
const DOW_FRI = 5
const DOW_SAT = 6
const YEAR = 2026
const NAMES = ['Ada', 'Bruno', 'Chen', 'Dara', 'Emil', 'Faye', 'Gus', 'Hana']

interface Rule {
  checks: number
  fails: string[]
}

const rules = new Map<string, Rule>()
const priority3 = { total: 0, matched: 0 }
const notes: string[] = []

function check(rule: string, ok: boolean, detail: string) {
  let entry = rules.get(rule)
  if (!entry) {
    entry = { checks: 0, fails: [] }
    rules.set(rule, entry)
  }
  entry.checks++
  if (!ok && entry.fails.length < 4) entry.fails.push(detail)
}

function worker(index: number, patch: Partial<Worker>): Worker {
  return { ...makeWorker(NAMES[index], index), id: `w${index}`, ...patch }
}

function settings(month: number, gap: 2 | 3 | 4, seed: number, holidays: number[] = []): MonthSettings {
  return { year: YEAR, month, holidays, gap, seed, pairs: [] }
}

function dowOf(settings: MonthSettings, day: number): number {
  return new Date(Date.UTC(settings.year, settings.month - 1, day)).getUTCDay()
}

function category(settings: MonthSettings, day: number): 'weekend' | 'thursday' | 'other' {
  const dow = dowOf(settings, day)
  const holiday = settings.holidays.includes(day)
  if (dow === DOW_FRI || dow === DOW_SAT) return 'weekend'
  if (dow === DOW_THU) return 'thursday'
  if (holiday) return 'weekend'
  return 'other'
}

function warnCovers(result: SolveResult, codes: string[], workerId?: string): boolean {
  return result.warnings.some(
    (w) => codes.includes(w.code) && (workerId === undefined || w.workerId === workerId),
  )
}

function inBlockTrio(workerBlocks: SolveResult['blocks'], workerId: string, a: number, b: number): boolean {
  return workerBlocks
    .filter((x) => x.workerId === workerId)
    .some((x) => {
      const set = new Set([x.thursday, x.saturday, x.wednesday].filter((d): d is number => d !== null))
      return set.has(a) && set.has(b)
    })
}

function verify(tag: string, settings: MonthSettings, workers: Worker[], result: SolveResult) {
  const total = daysInMonth(settings.year, settings.month)
  const included = workers.filter((w) => w.include)
  const byId = new Map(included.map((w) => [w.id, w]))

  // 1. every day owned exactly once by a worker who is on this month
  let owned = 0
  for (let d = 1; d <= total; d++) {
    const id = result.assignment[d - 1]
    if (id !== null && byId.has(id)) owned++
    check('every day owned exactly once', id !== null && byId.has(id), `${tag}: day ${d} = ${id ?? 'nobody'}`)
  }
  check('every day owned exactly once', result.assignment.length === total, `${tag}: ${result.assignment.length} slots for ${total} days`)
  check('every day owned exactly once', result.coverage.assigned === total, `${tag}: coverage ${result.coverage.assigned}/${total}`)
  void owned

  const daysFor = (id: string) => {
    const out: number[] = []
    for (let d = 1; d <= total; d++) if (result.assignment[d - 1] === id) out.push(d)
    return out
  }

  for (const w of included) {
    const days = daysFor(w.id)
    // 2. days off are hard exclusions (a fixed date on a day off wins, and says so)
    for (const d of w.daysOff) {
      check(
        'no shift on a day off',
        result.assignment[d - 1] !== w.id || warnCovers(result, ['fixed-on-dayoff', 'fixed-restored'], w.id),
        `${tag}: ${w.name} works day ${d} (day off) with no warning`,
      )
    }
    // 3. fixed dates are never moved
    for (const d of w.fixedDates) {
      if (d < 1 || d > total) continue
      check('fixed dates kept', result.assignment[d - 1] === w.id, `${tag}: ${w.name} lost fixed day ${d} (held by ${result.assignment[d - 1] ?? 'nobody'})`)
    }
    // 4. gap outside blocks
    let minRest: number | null = null
    for (let i = 1; i < days.length; i++) {
      if (inBlockTrio(result.blocks, w.id, days[i - 1], days[i])) continue
      const rest = days[i] - days[i - 1] - 1
      if (minRest === null || rest < minRest) minRest = rest
    }
    const stat = result.stats.find((s) => s.workerId === w.id)
    check('gap outside blocks', stat?.minRest === minRest, `${tag}: ${w.name} min rest ${stat?.minRest} vs recomputed ${minRest}`)
    const gapBroken = minRest !== null && minRest < settings.gap
    check(
      'gap outside blocks',
      !gapBroken || warnCovers(result, ['gap-broken', 'gap-relaxed'], w.id),
      `${tag}: ${w.name} has ${minRest} rest day(s), rule is ${settings.gap}, no warning`,
    )
    // 5. blocked-weekend triples
    if (w.blockedWeekend) {
      const blocks = result.blocks.filter((b) => b.workerId === w.id)
      for (const b of blocks) {
        const satExpected = b.thursday + 2
        const wedExpected = b.thursday + 6
        const parts = [b.thursday, satExpected, wedExpected].filter((d) => d >= 1 && d <= total)
        for (const d of parts) {
          check('blocked-weekend triples complete', result.assignment[d - 1] === w.id, `${tag}: ${w.name} block Thu ${b.thursday} missing day ${d}`)
        }
        check(
          'blocked-weekend triples complete',
          parts.every((d) => category(settings, d) === (d === b.thursday ? 'thursday' : d === satExpected ? 'weekend' : 'other')),
          `${tag}: ${w.name} block Thu ${b.thursday} sits on the wrong days`,
        )
      }
      const thursdayWithoutBlock = daysFor(w.id).filter(
        (d) => category(settings, d) === 'thursday' && !blocks.some((b) => b.thursday === d),
      )
      check(
        'blocked-weekend triples complete',
        thursdayWithoutBlock.length === 0 || warnCovers(result, ['block-missing'], w.id),
        `${tag}: ${w.name} holds Thursday ${thursdayWithoutBlock.join(',')} with no block`,
      )
    }
    // 6/7. spread and 8/9. exact targets
    if (stat) {
      check(
        'exact targets met',
        !stat.targets.totalExact || stat.total === stat.targets.total || warnCovers(result, ['count-unmet'], w.id),
        `${tag}: ${w.name} fixed count ${stat.targets.total} got ${stat.total}`,
      )
      check(
        'exact weekend quota met',
        !stat.targets.weekendExact || stat.weekend === stat.targets.weekend || warnCovers(result, ['weekend-quota-unmet'], w.id),
        `${tag}: ${w.name} weekend quota ${stat.targets.weekend} got ${stat.weekend}`,
      )
      check(
        'exact Thursday quota met',
        w.blockedWeekend ||
          !stat.targets.thursdayExact ||
          stat.thursday === stat.targets.thursday ||
          warnCovers(result, ['count-unmet', 'thursday-spread'], w.id),
        `${tag}: ${w.name} Thursday quota ${stat.targets.thursday} got ${stat.thursday}`,
      )
      // recomputed categories match the engine's own stats
      check(
        'stats match the roster',
        stat.weekend === days.filter((d) => category(settings, d) === 'weekend').length &&
          stat.thursday === days.filter((d) => category(settings, d) === 'thursday').length,
        `${tag}: ${w.name} category counts disagree with the roster`,
      )
    }
    // 10/11. Wednesday rules
    if (w.wantsWednesday) {
      const wednesdays = days.filter((d) => dowOf(settings, d) === DOW_WED)
      check('wants-Wednesday: at most one', wednesdays.length <= 1, `${tag}: ${w.name} holds ${wednesdays.length} Wednesdays`)
      if (wednesdays.length === 0) {
        const freeWednesday = result.days.some(
          (info) =>
            info.dow === DOW_WED &&
            result.assignment[info.day - 1] !== null &&
            !byId.get(result.assignment[info.day - 1] as string)?.wantsWednesday,
        )
        check(
          'wants-Wednesday: one when a Wednesday is free',
          !freeWednesday || warnCovers(result, ['wednesday-unmet'], w.id),
          `${tag}: ${w.name} asked for a Wednesday, a free one exists, none given, no warning`,
        )
      }
    }
  }

  // 12. Wednesday priority 3 — counted over the Wednesdays where it can apply
  for (const info of result.days) {
    if (info.dow !== DOW_WED) continue
    const holder = result.assignment[info.day - 1]
    const fri = info.day - 5
    if (!holder || fri < 1) continue
    if (dowOf(settings, fri) !== DOW_FRI) continue
    const target = result.assignment[fri - 1]
    if (!target) continue
    const tw = byId.get(target)
    const hw = byId.get(holder)
    if (!tw || !hw) continue
    // priority 1 (block) and priority 2 (a Wednesday request) outrank rule 3
    if (info.category !== 'other') continue
    if (hw.wantsWednesday || hw.blockedWeekend) continue
    const targetHasWednesday = daysFor(target).some((d) => dowOf(settings, d) === DOW_WED)
    if (tw.wantsWednesday && targetHasWednesday) continue
    const targetHasOther = daysFor(target).some((d) => category(settings, d) === 'other')
    if (!targetHasOther) continue
    priority3.total++
    if (holder === target) priority3.matched++
  }

  // 13. warnings carry a remedy
  for (const w of result.warnings) {
    check('every warning explains a remedy', typeof w.remedyKey === 'string' && w.remedyKey.startsWith('remedy.'), `${tag}: ${w.code} has no remedy`)
    check('every warning names a message', typeof w.key === 'string' && w.key.length > 3, `${tag}: ${w.code} has no message key`)
  }

  // 14. holiday days are covered
  for (const h of settings.holidays) {
    if (h < 1 || h > total) continue
    check('holiday days covered', result.assignment[h - 1] !== null, `${tag}: holiday ${h} left open`)
  }
}

function run(tag: string, s: MonthSettings, workers: Worker[], pins = []) {
  const a = solve(s, workers, pins)
  verify(tag, s, workers, a)
  for (const pin of pins) {
    if (pin.workerId === null) continue
    check('pinned days kept', a.assignment[pin.day - 1] === pin.workerId, `${tag}: pin day ${pin.day} lost`)
  }
  const b = solve(s, workers, pins)
  check('same seed, same roster', JSON.stringify(a.assignment) === JSON.stringify(b.assignment), `${tag}: seed ${s.seed} is not deterministic`)
  return a
}

const started = Date.now()
let solves = 0

for (const count of [4, 6, 8]) {
  for (let month = 1; month <= 12; month++) {
    const base = Array.from({ length: count }, (_, i) => worker(i, {}))

    // A. plain roster
    run(`${count}w ${YEAR}-${month} plain`, settings(month, 3, 100 + month), base)
    solves++

    // B. blocks and Wednesday requests
    const blocked = base.map((w, i) => ({
      ...w,
      blockedWeekend: i === count - 1,
      wantsWednesday: i === 1 || i === 2,
    }))
    run(`${count}w ${YEAR}-${month} blocks`, settings(month, 3, 200 + month), blocked)
    solves++

    // C. every constraint at once
    const total = daysInMonth(YEAR, month)
    const constrained = base.map((w, i) => {
      if (i === 0) return { ...w, daysOff: [3, 4, Math.min(total, 11)] }
      if (i === 1) return { ...w, fixedDates: [7], weekendQuota: 2 }
      if (i === 2) return { ...w, fixedCount: 6, thuQuota: 1 }
      if (i === 3) return { ...w, wantsWednesday: true, daysOff: [Math.min(total, 15)] }
      if (i === 4) return { ...w, blockedWeekend: true }
      if (i === 5) return { ...w, fixedDates: [min(total, 21)], fixedCount: 5 }
      return w
    })
    const holidays = month % 3 === 0 ? [Math.min(total, 9)] : []
    run(`${count}w ${YEAR}-${month} constraints`, settings(month, 3, 300 + month, holidays), constrained)
    solves++

    // D. tighter and looser gap
    run(`${count}w ${YEAR}-${month} gap-2`, settings(month, 2, 400 + month), base)
    run(`${count}w ${YEAR}-${month} gap-4`, settings(month, 4, 500 + month), base)
    solves += 2
  }
}

// E. pinned days survive a re-solve
{
  const base = [0, 1, 2, 3].map((i) => worker(i, {}))
  run('4w pins', settings(11, 3, 777), base, [
    { day: 5, workerId: 'w2' },
    { day: 12, workerId: 'w0' },
  ])
  solves++
}

// F. impossible input reports errors instead of throwing
{
  const total = daysInMonth(YEAR, 12)
  const impossible = [
    worker(0, { daysOff: Array.from({ length: total }, (_, i) => i + 1) }),
    worker(1, { fixedDates: [2], daysOff: [2] }),
    worker(2, {}),
    worker(3, { include: false, fixedDates: [6] }),
  ]
  const result = solve(settings(12, 3, 999), impossible, [])
  check('impossible input warns instead of crashing', result.warnings.length > 0, 'no warnings for impossible input')
  verify('4w impossible', settings(12, 3, 999), impossible, result)
  solves++
}

// G. the year summary and its Excel shapes
{
  const state = defaultState()
  const months = Array.from({ length: 12 }, (_, i) => solveYearMonth(state, i + 1))
  const ordered = state.workers
    .filter((w) => w.include)
    .map((w) => ({ id: w.id, name: w.name, color: w.color }))
  const totals = yearTotals(months, ordered)
  const tsv = yearTSV(state.settings.year, months, totals)
  const lines = tsv.split('\n')
  const dataRows = lines.filter((l) => /\t/.test(l))
  check('year view covers every month', months.length === 12 && months.every((m) => m.status !== 'not-run'), 'a month did not solve')
  check(
    'year totals add up',
    totals.every((t) => t.total === t.weekend + t.thursday + t.other),
    'a year total is not the sum of its categories',
  )
  check(
    'Excel copy matches the Year Summary shape',
    dataRows.length === 12 * ordered.length + 2 + ordered.length && dataRows.every((l) => l.split('\t').length === 7),
    `the copied sheet has ${dataRows.length} rows, expected ${12 * ordered.length + 2 + ordered.length}`,
  )
  check(
    'Excel copy keeps every day worked',
    months.every((m) => m.workers.every((w) => w.daysText === w.days.map((d) => String(d).padStart(2, '0')).join(' - '))),
    'a days-worked string does not match the roster',
  )
  solves++
}

// H. weekend separations from plain-language rules
{
  const pairs = (a: string, b: string) => [{ a, b }]
  for (const month of [3, 7, 11]) {
    const people = [worker(0, {}), worker(1, {}), worker(2, {}), worker(3, {})]
    const s: MonthSettings = { ...settings(month, 3, 4242), pairs: pairs('w0', 'w1') }
    const result = solve(s, people, [])
    const weeks = new Map<number, Set<string>>()
    for (const w of result.stats) {
      for (const d of w.days) {
        if (category(s, d) !== 'weekend') continue
        const dow = dowOf(s, d)
        const friday = dow === DOW_SAT ? d - 1 : d
        const key = Math.floor(friday / 7)
        if (!weeks.has(key)) weeks.set(key, new Set())
        weeks.get(key)!.add(w.id)
      }
    }
    const clashes = [...weeks.values()].filter((ids) => ids.has('w0') && ids.has('w1'))
    check('separated pair never shares a weekend', clashes.length === 0, `month ${month}: ${clashes.length} shared weekends`)
    check(
      'separated pair still fills the month',
      result.coverage.assigned === result.coverage.total,
      `month ${month}: ${result.coverage.assigned}/${result.coverage.total} days filled`,
    )
    solves++
  }

  // Forced conflict: two workers, a pair rule, nobody can cover the other weekend.
  const duo = [worker(0, {}), worker(1, {})]
  const tight: MonthSettings = { ...settings(4, 4, 777), pairs: pairs('w0', 'w1') }
  const forced = solve(tight, duo, [])
  check(
    'a pair that cannot be honoured warns instead of failing silently',
    forced.coverage.assigned === forced.coverage.total || warnCovers(forced, ['pair-same-weekend', 'uncovered']),
    'days went uncovered with no warning',
  )
  solves++
}

// I. plain-speak: a sentence becomes the constraints the engine sees
{
  const state = defaultState()
  const spec = parseSentence(
    'Avoid putting Karim and Yacine on the same weekend this month, and give Nadia Friday off.',
    state,
  )
  const pair = spec.rules.find((r) => r.kind === 'separate')
  const fridays = spec.rules.find((r) => r.kind === 'day-off')
  const karim = state.workers.find((w) => w.name === 'Karim')!
  const yacine = state.workers.find((w) => w.name === 'Yacine')!
  check(
    'sentence reads the weekend separation',
    !!pair && pair.workerIds.includes(karim.id) && pair.workerIds.includes(yacine.id),
    'the pair rule named the wrong workers',
  )
  check(
    'sentence reads "Nadia Friday off" as her Fridays',
    !!fridays &&
      fridays.days.length > 0 &&
      fridays.days.every((d) => dowOf(state.settings, d) === DOW_FRI),
    'the day-off rule did not land on Fridays only',
  )

  let applied = state
  const undos: ((s: typeof state) => typeof state)[] = []
  for (const rule of spec.rules) {
    const next = applyRule(applied, rule)
    applied = next.state
    undos.push(next.revert)
  }
  const nadia = applied.workers.find((w) => w.name === 'Nadia')!
  check(
    'applying the sentence changes the roster settings',
    nadia.daysOff.some((d) => dowOf(state.settings, d) === DOW_FRI) && applied.settings.pairs.length === 1,
    'applying the sentence left the state untouched',
  )
  check(
    'undoing every rule restores the original state',
    undos.reduceRight((s, undo) => undo(s), applied).workers.every((w) => {
      const before = state.workers.find((b) => b.id === w.id)!
      return JSON.stringify(before.daysOff) === JSON.stringify(w.daysOff)
    }),
    'undo did not restore the original days off',
  )

  const taken = solve({ ...applied.settings }, applied.workers, applied.pins)
  const weekendsOf = (id: string) => {
    const w = taken.stats.find((x) => x.workerId === id)!
    return w.days.filter((d) => category(applied.settings, d) === 'weekend').map((d) => Math.floor(d / 7))
  }
  const shared = weekendsOf(karim.id).filter((k) => weekendsOf(yacine.id).includes(k))
  check('a spoken separation reaches the engine', shared.length === 0, `${shared.length} shared weekends after applying`)
  solves++
}

function min(a: number, b: number) {
  return a < b ? a : b
}

let failed = 0
const lines: string[] = []
for (const [rule, entry] of rules) {
  if (entry.fails.length > 0) failed++
  lines.push(`${entry.fails.length === 0 ? 'PASS' : 'FAIL'}  ${rule} — ${entry.checks} checks`)
  for (const f of entry.fails) lines.push(`      ${f}`)
}
console.log(lines.join('\n'))
console.log(
  `\n${solves} rosters solved over ${YEAR} (4/6/8 workers), ${rules.size} rules, ${failed} failing, ${Date.now() - started}ms`,
)
const ruleMiss = priority3.total - priority3.matched
console.log(`Wednesday priority-3: ${priority3.matched}/${priority3.total} eligible Wednesdays went to the Friday-5 worker`)
if (ruleMiss > 0) notes.push(`${ruleMiss} rule-3 Wednesdays could not be moved`)
if (rules.size > 0 && notes.length > 0) console.log(`Notes: ${notes.join('; ')}`)
if (failed > 0) process.exit(1)
