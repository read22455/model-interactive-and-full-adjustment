/** Day-of-week helpers. JS convention: 0 = Sunday ... 6 = Saturday. */
export const DOW_SUNDAY = 0
export const DOW_MONDAY = 1
export const DOW_THURSDAY = 4
export const DOW_FRIDAY = 5
export const DOW_SATURDAY = 6
export const DOW_WEDNESDAY = 3

export type Category = 'weekend' | 'thursday' | 'other'

export interface DayInfo {
  day: number
  dow: number
  category: Category
  holiday: boolean
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function buildMonth(year: number, month: number, holidays: number[]): DayInfo[] {
  const total = new Date(year, month, 0).getDate()
  const holidaySet = new Set(holidays)
  const days: DayInfo[] = []
  for (let d = 1; d <= total; d++) {
    const dow = new Date(year, month - 1, d).getDay()
    const holiday = holidaySet.has(d)
    let category: Category = 'other'
    if (dow === DOW_FRIDAY || dow === DOW_SATURDAY) category = 'weekend'
    else if (dow === DOW_THURSDAY) category = 'thursday'
    // A holiday that is not already Fri/Sat is promoted to Weekend.
    if (holiday && category !== 'weekend' && dow !== DOW_THURSDAY) category = 'weekend'
    days.push({ day: d, dow, category, holiday })
  }
  return days
}

export function firstWeekdayOffset(year: number, month: number): number {
  // Monday-first grid offset.
  const dow = new Date(year, month - 1, 1).getDay()
  return (dow + 6) % 7
}

export function formatDow(dow: number): string {
  return WEEKDAY_LABELS[(dow + 6) % 7]
}

export function parseDayList(raw: string, maxDay: number): number[] {
  return raw
    .split(/[,\s]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .map((token) => Number.parseInt(token, 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxDay)
    .sort((a, b) => a - b)
    .filter((n, i, arr) => i === 0 || arr[i - 1] !== n)
}

export function parseHolidays(raw: string, year: number, month: number): number[] {
  const out: number[] = []
  for (const token of raw.split(/[,\s]+/)) {
    const t = token.trim()
    if (!t) continue
    let day: number | null = null
    let mm = month
    // Accept dd/mm/yyyy, dd/mm or a plain day number.
    const full = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    const short = t.match(/^(\d{1,2})[/-](\d{1,2})$/)
    const bare = t.match(/^(\d{1,2})$/)
    if (full) {
      day = Number(full[1])
      mm = Number(full[2])
      if (Number(full[3]) !== year) day = null
    } else if (short) {
      day = Number(short[1])
      mm = Number(short[2])
    } else if (bare) {
      day = Number(bare[1])
    }
    if (day === null || mm !== month) continue
    const total = daysInMonthOf(year, mm)
    if (day >= 1 && day <= total && !out.includes(day)) out.push(day)
  }
  return out.sort((a, b) => a - b)
}

function daysInMonthOf(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}
