import { buildMonth, formatDow, type DayInfo } from './month'
import { daysInMonth, type GapMode, type Worker, type WorkbenchState } from './model'
import { msg, type MsgSpec } from './message'

/**
 * Plain Speak: one sentence in, named constraints out.
 * Deterministic on-device reading — no network, no model call, so it works
 * offline in the Android build and gives the same answer every time.
 */

export type SpokenKind =
  | 'day-off'
  | 'day-on'
  | 'fixed-date'
  | 'count'
  | 'open-day'
  | 'separate'
  | 'gap'
  | 'weekend-quota'
  | 'thursday-quota'

export interface SpokenRule {
  id: string
  kind: SpokenKind
  /** What a manager would call this rule, as a catalog reference. */
  label: MsgSpec
  /** The concrete effect, with real dates. */
  detail: MsgSpec
  workerIds: string[]
  workerNames: string[]
  days: number[]
  value?: number
  pair?: [string, string]
}

export interface ParsedSentence {
  rules: SpokenRule[]
  /** Pieces the reader could not turn into a rule. */
  unmatched: string[]
  /** Names typed that are not on the team. */
  unknownNames: string[]
}

const WEEKDAY_WORDS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
}

const OFF_WORDS = [
  'off',
  'free',
  'away',
  'unavailable',
  'leave',
  'holiday',
  'rest',
  "can't work",
  'cannot work',
  'not working',
  'no shift',
  'no shifts',
  'out',
  'booked',
  'skip',
]

const ON_WORDS = ['works', 'work', 'working', 'available', 'assign', 'cover', 'on duty', 'in', 'prefer', 'needs', 'wants']

function hasWord(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z])${escaped}($|[^a-z])`).test(text)
}

/** Same, but accepts the plural ("Fridays", "weekends"). */
function hasDayWord(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z])${escaped}s?($|[^a-z])`).test(text)
}

function anyWord(text: string, phrases: string[]): boolean {
  return phrases.some((p) => hasWord(text, p))
}

/** Worker names become @0 / @1 tokens, so "Karim and Yacine" never splits in two. */
function tokenizeNames(text: string, workers: Worker[]): { marked: string; used: Worker[] } {
  let marked = text.toLowerCase()
  const used: Worker[] = []
  const ordered = [...workers].sort((a, b) => b.name.length - a.name.length)
  for (const w of ordered) {
    const own = w.name.toLowerCase().trim()
    if (!own) continue
    const first = own.split(/\s+/)[0]
    const patterns = own.includes(' ') ? [own, first] : [own]
    let hit = false
    for (const p of patterns) {
      const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`\\b${escaped}\\b`, 'g')
      if (!re.test(marked)) continue
      const token = `@${used.length}`
      marked = marked.replace(new RegExp(`\\b${escaped}\\b`, 'g'), token)
      hit = true
      break
    }
    if (hit) used.push(w)
  }
  return { marked, used }
}

function splitClauses(marked: string): string[] {
  // "Karim and Yacine" names one pair, not two clauses.
  const joined = marked.replace(/(@\d+)\s*,?\s*(?:and|&)\s*(@\d+)/g, '$1+$2')
  return joined
    .split(/[,;.!?]|\band\b|\bthen\b|\balso\b|\bplus\b|\b&/g)
    .map((c) => c.trim())
    .filter(Boolean)
}

function numbersIn(clause: string, max: number): number[] {
  // Name tokens carry digits; they are not dates.
  const clean = clause.replace(/@\d+/g, ' ')
  const out: number[] = []
  // Ranges first: "3-9", "3 to 9", "12 through 16".
  const rangeRe = /\b(\d{1,2})\s*(?:-|–|to|through|until)\s*(\d{1,2})\b/g
  let m: RegExpExecArray | null
  while ((m = rangeRe.exec(clean))) {
    const from = Number(m[1])
    const to = Number(m[2])
    for (let d = Math.min(from, to); d <= Math.max(from, to); d++) {
      if (d >= 1 && d <= max) out.push(d)
    }
  }
  const stripped = clean.replace(rangeRe, ' ')
  const singleRe = /\b(\d{1,2})(?:st|nd|rd|th)?\b/g
  while ((m = singleRe.exec(stripped))) {
    const n = Number(m[1])
    if (n >= 1 && n <= max) out.push(n)
  }
  return [...new Set(out)].sort((a, b) => a - b)
}

function dowDays(days: DayInfo[], dow: number): number[] {
  return days.filter((d) => d.dow === dow).map((d) => d.day)
}

function weekendDays(days: DayInfo[]): number[] {
  return days.filter((d) => d.category === 'weekend').map((d) => d.day)
}

function weekdayDays(days: DayInfo[]): number[] {
  return days.filter((d) => d.category !== 'weekend').map((d) => d.day)
}

function shortList(days: number[]): string {
  if (days.length === 0) return 'no days'
  if (days.length <= 6) return days.join(', ')
  return `${days.slice(0, 5).join(', ')} … ${days[days.length - 1]}`
}

/** "Fri 4, 11, 18" when every day shares one weekday, otherwise "4, 11, 18". */
function dayLabel(days: number[], monthDays: DayInfo[]): string {
  if (days.length === 0) return 'no days'
  const dows = new Set(days.map((d) => monthDays[d - 1]?.dow))
  const list = shortList(days)
  if (dows.size !== 1) return list
  const dow = [...dows][0]
  if (dow === undefined) return list
  return `${formatDow(dow)} ${list}`
}

function workerNames(ids: string[], workers: Worker[]): string[] {
  return ids.map((id) => workers.find((w) => w.id === id)?.name ?? 'unknown')
}

function joinNames(names: string[]): string {
  if (names.length === 0) return 'everyone'
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function weekdayWord(clause: string): string | null {
  for (const word of ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']) {
    if (hasDayWord(clause, word)) return word.charAt(0).toUpperCase() + word.slice(1)
  }
  return null
}

function ordinal(n: number): string {
  const suffix = ['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14 ? 0 : n % 10) as number] ?? 'th'
  return `${n}${suffix}`
}

/** "the 25th" for one day, "4, 11, 18" for several. */
function dayWords(days: number[]): string {
  if (days.length === 0) return 'those days'
  if (days.length === 1) return `the ${ordinal(days[0])}`
  return shortList(days)
}

export function parseSentence(
  text: string,
  state: WorkbenchState,
  join: (names: string[]) => string = joinNames,
): ParsedSentence {
  const trimmed = text.trim()
  const empty: ParsedSentence = { rules: [], unmatched: [], unknownNames: [] }
  if (!trimmed) return empty

  const workers = state.workers
  const monthDays = buildMonth(state.settings.year, state.settings.month, state.settings.holidays)
  const maxDay = daysInMonth(state.settings.year, state.settings.month)
  const { marked, used } = tokenizeNames(trimmed, workers)
  const clauses = splitClauses(marked)

  const rules: SpokenRule[] = []
  const unmatched: string[] = []
  const unknownNames: string[] = []
  const seen = new Set<string>()
  let seq = 0

  const push = (rule: Omit<SpokenRule, 'id'>) => {
    const key = `${rule.kind}:${rule.workerIds.join('|')}:${rule.days.join('|')}:${rule.value ?? ''}:${rule.pair?.join('|') ?? ''}`
    if (seen.has(key)) return
    seen.add(key)
    seq += 1
    rules.push({ ...rule, id: `r${seq}` })
  }

  const everyoneHint = used.length === 0 && anyWord(marked, ['everyone', 'everybody', 'the team', 'all of them', 'anyone'])

  for (const clause of clauses) {
    const ids = [...clause.matchAll(/@(\d+)/g)].map((m) => used[Number(m[1])]?.id).filter(Boolean) as string[]
    const uniqueIds = [...new Set(ids)]
    const names = workerNames(uniqueIds, workers)
    const numbers = numbersIn(clause, maxDay)

    // --- separation: "Karim and Yacine never on the same weekend" ----------
    const separateAsk =
      /(same weekend|same shift|same day|together|clash|overlap|different weekend|not .*weekend|avoid .*weekend)/.test(clause) &&
      uniqueIds.length >= 2
    if (separateAsk) {
      for (let i = 0; i < uniqueIds.length - 1; i++) {
        for (let j = i + 1; j < uniqueIds.length; j++) {
          const a = uniqueIds[i]
          const b = uniqueIds[j]
          push({
            kind: 'separate',
            label: msg('rule.separate.label', { a: names[i], b: names[j] }),
            detail: msg('rule.separate.detail'),
            workerIds: [a, b],
            workerNames: [names[i], names[j]],
            days: [],
            pair: [a, b],
          })
        }
      }
      continue
    }

    // --- rest gap: "3 days between shifts" ---------------------------------
    if (/(between (shifts|days)|gap|rest days|days? apart|consecutive)/.test(clause) && uniqueIds.length === 0) {
      const n = numbers.find((v) => v >= 2 && v <= 4)
      if (n) {
        push({
          kind: 'gap',
          label: msg('rule.gap.label', { n }),
          detail: msg('rule.gap.detail', { n }),
          workerIds: [],
          workerNames: [],
          days: [],
          value: n,
        })
        continue
      }
    }

    // --- weekend quota: "Nadia wants 3 weekends" --------------------------
    if (uniqueIds.length > 0 && /weekend/.test(clause) && /want|need|exactly|at least|only|quota|do/.test(clause)) {
      const n = numbers[0]
      if (n !== undefined && n <= 10) {
        push({
          kind: 'weekend-quota',
          label: msg('rule.weekendQuota.label', { names: join(names), count: names.length, n }),
          detail: msg('rule.weekendQuota.detail', { n }),
          workerIds: uniqueIds,
          workerNames: names,
          days: [],
          value: n,
        })
        continue
      }
    }

    // --- Thursday quota: "Dara works 2 Thursdays" -------------------------
    if (uniqueIds.length > 0 && hasDayWord(clause, 'thursday')) {
      const n = numbers[0]
      if (n !== undefined && n <= 5) {
        push({
          kind: 'thursday-quota',
          label: msg('rule.thursdayQuota.label', { names: join(names), count: names.length, n }),
          detail: msg('rule.thursdayQuota.detail', { n }),
          workerIds: uniqueIds,
          workerNames: names,
          days: [],
          value: n,
        })
        continue
      }
    }

    // --- day targets ------------------------------------------------------
    let days: number[] = []
    let source = ''
    const weekendAsk = /weekend/.test(clause) && !/weekday/.test(clause)
    const weekdayAsk = /weekday/.test(clause)
    if (weekendAsk) {
      days = weekendDays(monthDays)
      source = 'weekend'
    } else if (weekdayAsk) {
      days = weekdayDays(monthDays)
      source = 'weekday'
    } else {
      const dows = Object.entries(WEEKDAY_WORDS)
        .filter(([word]) => hasDayWord(clause, word))
        .map(([, dow]) => dow)
      if (dows.length > 0) {
        days = [...new Set(dows)].flatMap((dow) => dowDays(monthDays, dow)).sort((a, b) => a - b)
        source = 'dow'
      } else if (numbers.length > 0) {
        days = numbers
        source = 'date'
      }
    }

    const wantsOff = anyWord(clause, OFF_WORDS)
    const wantsOn = anyWord(clause, ON_WORDS)

    // --- nobody works a day ----------------------------------------------
    const nobody = /(no ?one|nobody|nobody works|all off|closed|keep .* clear|leave .* empty)/.test(clause)
    if (nobody && uniqueIds.length === 0 && days.length > 0) {
      push({
        kind: 'open-day',
        label: msg('rule.openDay.label', { days: shortList(days) }),
        detail: msg('rule.openDay.detail', { days: shortList(days), count: days.length }),
        workerIds: [],
        workerNames: [],
        days,
        value: undefined,
      })
      continue
    }

    // --- exact working days: "Karim works 20 days" ------------------------
    if (
      uniqueIds.length > 0 &&
      source !== 'dow' &&
      !weekendAsk &&
      /(day|shift)s?\b/.test(clause) &&
      numbers.length === 1 &&
      numbers[0] >= 5 &&
      numbers[0] <= maxDay
    ) {
      const n = numbers[0]
      push({
        kind: 'count',
        label: msg('rule.count.label', { names: join(names), count: names.length, n }),
        detail: msg('rule.count.detail', { n }),
        workerIds: uniqueIds,
        workerNames: names,
        days: [],
        value: n,
      })
      continue
    }

    if (days.length === 0) {
      unmatched.push(describeClause(clause))
      continue
    }

    if (uniqueIds.length === 0) {
      if (everyoneHint && days.length > 0) {
        const all = workers.filter((w) => w.include).map((w) => w.id)
        push({
          kind: 'day-off',
          label: msg('rule.everyoneOff.label', { days: shortList(days) }),
          detail: msg('rule.everyoneOff.detail', { days: dayLabel(days, monthDays) }),
          workerIds: all,
          workerNames: workerNames(all, workers),
          days,
        })
        continue
      }
      unmatched.push(describeClause(clause))
      continue
    }

    if (wantsOff || (!wantsOn && source !== 'date')) {
      const dowWord = weekdayWord(clause)
      push({
        kind: 'day-off',
        label: msg('rule.dayOff.label', {
          names: join(names),
          count: names.length,
          source,
          dow: dowWord ?? '',
          days: dayWords(days),
        }),
        detail: msg('rule.dayOff.detail', { days: dayLabel(days, monthDays) }),
        workerIds: uniqueIds,
        workerNames: names,
        days,
      })
      continue
    }

    if (source === 'date' && wantsOn) {
      push({
        kind: 'fixed-date',
        label: msg('rule.fixedDate.label', {
          names: join(names),
          count: names.length,
          days: dayWords(days),
        }),
        detail: msg('rule.fixedDate.detail', { days: dayLabel(days, monthDays) }),
        workerIds: uniqueIds,
        workerNames: names,
        days,
      })
      continue
    }

    push({
      kind: 'day-on',
      label: msg('rule.dayOn.label', {
        names: join(names),
        count: names.length,
        days: weekdayWord(clause) ? `${weekdayWord(clause)}s` : dayWords(days),
      }),
      detail: msg('rule.dayOn.detail', { days: dayLabel(days, monthDays) }),
      workerIds: uniqueIds,
      workerNames: names,
      days,
    })
  }

  return { rules, unmatched, unknownNames }
}

function describeClause(clause: string): string {
  return clause.replace(/@(\d+)/g, '').replace(/\s+/g, ' ').trim()
}

/* ---- applying --------------------------------------------------------- */

export interface AppliedRule {
  rule: SpokenRule
  /** State with the rule applied. */
  state: WorkbenchState
  revert: (state: WorkbenchState) => WorkbenchState
}

function mapWorkers(state: WorkbenchState, ids: string[], fn: (w: Worker) => Worker): WorkbenchState {
  return { ...state, workers: state.workers.map((w) => (ids.includes(w.id) ? fn(w) : w)) }
}

/** Apply one rule and hand back the exact inverse of what it touched. */
export function applyRule(state: WorkbenchState, rule: SpokenRule): AppliedRule {
  switch (rule.kind) {
    case 'day-off': {
      const state2 = mapWorkers(state, rule.workerIds, (w) => ({
        ...w,
        daysOff: [...new Set([...w.daysOff, ...rule.days])].sort((a, b) => a - b),
      }))
      return {
        rule,
        state: state2,
        revert: (now) =>
          mapWorkers(now, rule.workerIds, (w) => ({
            ...w,
            daysOff: w.daysOff.filter((d) => !rule.days.includes(d)),
          })),
      }
    }
    case 'day-on': {
      const state2 = mapWorkers(state, rule.workerIds, (w) => ({
        ...w,
        daysOff: w.daysOff.filter((d) => !rule.days.includes(d)),
      }))
      const before = new Map(state.workers.map((w) => [w.id, [...w.daysOff]]))
      return {
        rule,
        state: state2,
        revert: (now) =>
          mapWorkers(now, rule.workerIds, (w) => ({ ...w, daysOff: before.get(w.id) ?? w.daysOff })),
      }
    }
    case 'fixed-date': {
      const state2 = mapWorkers(state, rule.workerIds, (w) => ({
        ...w,
        fixedDates: [...new Set([...w.fixedDates, ...rule.days])].sort((a, b) => a - b),
        daysOff: w.daysOff.filter((d) => !rule.days.includes(d)),
      }))
      return {
        rule,
        state: state2,
        revert: (now) =>
          mapWorkers(now, rule.workerIds, (w) => ({
            ...w,
            fixedDates: w.fixedDates.filter((d) => !rule.days.includes(d)),
          })),
      }
    }
    case 'count': {
      const before = new Map(state.workers.map((w) => [w.id, w.fixedCount]))
      const state2 = mapWorkers(state, rule.workerIds, (w) => ({ ...w, fixedCount: rule.value ?? null }))
      return {
        rule,
        state: state2,
        revert: (now) =>
          mapWorkers(now, rule.workerIds, (w) => ({ ...w, fixedCount: before.get(w.id) ?? null })),
      }
    }
    case 'weekend-quota': {
      const before = new Map(state.workers.map((w) => [w.id, w.weekendQuota]))
      const state2 = mapWorkers(state, rule.workerIds, (w) => ({ ...w, weekendQuota: rule.value ?? null }))
      return {
        rule,
        state: state2,
        revert: (now) =>
          mapWorkers(now, rule.workerIds, (w) => ({ ...w, weekendQuota: before.get(w.id) ?? null })),
      }
    }
    case 'thursday-quota': {
      const before = new Map(state.workers.map((w) => [w.id, w.thuQuota]))
      const state2 = mapWorkers(state, rule.workerIds, (w) => ({ ...w, thuQuota: rule.value ?? null }))
      return {
        rule,
        state: state2,
        revert: (now) =>
          mapWorkers(now, rule.workerIds, (w) => ({ ...w, thuQuota: before.get(w.id) ?? null })),
      }
    }
    case 'open-day': {
      const existing = new Set(state.pins.map((p) => p.day))
      const added = rule.days.filter((d) => !existing.has(d))
      const state2: WorkbenchState = {
        ...state,
        pins: [...state.pins.filter((p) => !rule.days.includes(p.day)), ...rule.days.map((day) => ({ day, workerId: null }))],
      }
      return { rule, state: state2, revert: (now) => ({ ...now, pins: now.pins.filter((p) => !added.includes(p.day)) }) }
    }
    case 'separate': {
      const pair = rule.pair
      if (!pair) return { rule, state, revert: (now) => now }
      const state2: WorkbenchState = {
        ...state,
        settings: { ...state.settings, pairs: [...state.settings.pairs, { a: pair[0], b: pair[1] }] },
      }
      return {
        rule,
        state: state2,
        revert: (now) => ({
          ...now,
          settings: {
            ...now.settings,
            pairs: now.settings.pairs.filter((p) => !(p.a === pair[0] && p.b === pair[1])),
          },
        }),
      }
    }
    case 'gap': {
      const before = state.settings.gap
      const state2: WorkbenchState = {
        ...state,
        settings: { ...state.settings, gap: (rule.value ?? 3) as GapMode },
      }
      return {
        rule,
        state: state2,
        revert: (now) => ({ ...now, settings: { ...now.settings, gap: before } }),
      }
    }
    default:
      return { rule, state, revert: (now) => now }
  }
}

export const EXAMPLE_SENTENCES = [
  'Avoid putting Karim and Yacine on the same weekend this month, and give Nadia Friday off.',
  'Nobody works the 25th, and Karim works the 14th.',
  'Sami is off weekends and everyone gets 3 days between shifts.',
  'Yacine takes 2 Thursdays and Karim works exactly 18 days.',
]

export const SUPPORTED = [
  'Who is off, and which days',
  'Two people never on the same weekend',
  'A day nobody works',
  'A day someone must work',
  'Exact working days or weekends',
]
