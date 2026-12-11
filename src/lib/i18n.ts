import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  LOCALES,
  messages,
  type Locale,
  type MsgKey,
  type Params,
} from '../locales/catalog'
import { msg, type MsgSpec } from './message'
import { formatMessage } from './messageFormat'

export type { Locale, MsgKey, Params, MsgSpec }
export { LOCALES, msg }

export type Dir = 'ltr' | 'rtl'

/** Names are always written in their own language, the way pickers do it. */
export const LOCALE_LABEL: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
  ar: 'العربية',
}

export const LOCALE_TAG: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar' }

export const LOCALE_DIR: Record<Locale, Dir> = { en: 'ltr', fr: 'ltr', ar: 'rtl' }

const STORAGE_KEY = 'shift-workbench.locale.v1'

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'fr' || value === 'ar'
}

/** URL first (shareable), then the saved choice, then the browser, then English. */
export function detectLocale(): Locale {
  if (typeof window === 'undefined') return 'en'
  const fromUrl = new URLSearchParams(window.location.search).get('lang')
  if (isLocale(fromUrl)) return fromUrl
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isLocale(saved)) return saved
  } catch {
    /* storage blocked: fall through to the browser language */
  }
  for (const tag of navigator.languages ?? []) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return 'en'
}

export function persistLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    /* storage blocked: the choice lasts for this session only */
  }
  const url = new URL(window.location.href)
  if (url.searchParams.get('lang') !== null) {
    url.searchParams.set('lang', locale)
    window.history.replaceState(window.history.state, '', url)
  }
}

/* Cache one formatter of each shape per locale: the roster renders hundreds of
 * numbers and day names per solve, and constructing Intl objects is not cheap. */
const numberFormats = new Map<string, Intl.NumberFormat>()
const dateFormats = new Map<string, Intl.DateTimeFormat>()
const listFormats = new Map<string, Intl.ListFormat>()

function listFormat(tag: string): Intl.ListFormat {
  let format = listFormats.get(tag)
  if (!format) {
    format = new Intl.ListFormat(tag, { type: 'conjunction', style: 'long' })
    listFormats.set(tag, format)
  }
  return format
}

function numberFormat(tag: string, options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${tag}:${JSON.stringify(options ?? {})}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(tag, options)
    numberFormats.set(key, format)
  }
  return format
}

function dateFormat(tag: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${tag}:${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(tag, { timeZone: 'UTC', ...options })
    dateFormats.set(key, format)
  }
  return format
}

/** Month 1-12 as a real Date, in UTC so no timezone can shift it a day. */
function monthDate(month: number): Date {
  return new Date(Date.UTC(2000, month - 1, 1))
}

function weekdayDate(dow: number): Date {
  // 2024-01-01 was a Monday; offset from there to the requested Sunday-based day.
  return new Date(Date.UTC(2024, 0, 1 + ((dow + 6) % 7)))
}

export interface I18n {
  locale: Locale
  dir: Dir
  tag: string
  setLocale: (locale: Locale) => void
  t: (key: MsgKey, params?: Params) => string
  /** 1 234,5 / 1 234,5 / ١٢٣٤٫٥ depending on the locale. */
  number: (value: number) => string
  /** No grouping — for years, seeds and other identifiers, never "2,026". */
  plain: (value: number) => string
  percent: (value: number) => string
  monthName: (month: number) => string
  monthShort: (month: number) => string
  monthYear: (year: number, month: number) => string
  /** "12 December" — the day inside a named month, for screen readers. */
  dayInMonth: (day: number) => string
  weekdayShort: (dow: number) => string
  weekdayLong: (dow: number) => string
  /** "Karim, Yacine and Nadia" / "كريم وياسين ونادية" — a real conjunction list. */
  list: (items: string[]) => string
  time: (timestamp: number) => string
}

function build(locale: Locale, setLocale: (locale: Locale) => void): I18n {
  const tag = LOCALE_TAG[locale]
  const catalog = messages[locale]

  const t = (key: MsgKey, params: Params = {}) => {
    const template = catalog[key]
    if (template === undefined) return String(key)
    if (!/\{/.test(template)) return template
    return formatMessage(template, params, tag)
  }

  const number = (value: number) => numberFormat(tag).format(value)

  return {
    locale,
    dir: LOCALE_DIR[locale],
    tag,
    setLocale,
    t,
    number,
    plain: (value: number) => numberFormat(tag, { useGrouping: false }).format(value),
    percent: (value: number) => numberFormat(tag, { style: 'percent' }).format(value / 100),
    monthName: (month: number) => dateFormat(tag, { month: 'long' }).format(monthDate(month)),
    monthShort: (month: number) => dateFormat(tag, { month: 'short' }).format(monthDate(month)),
    monthYear: (year: number, month: number) =>
      dateFormat(tag, { month: 'long', year: 'numeric' }).format(
        new Date(Date.UTC(year, month - 1, 1)),
      ),
    dayInMonth: (day: number) => dateFormat(tag, { day: 'numeric', month: 'long' }).format(
      new Date(Date.UTC(2000, 0, day)),
    ),
    weekdayShort: (dow: number) => dateFormat(tag, { weekday: 'short' }).format(weekdayDate(dow)),
    weekdayLong: (dow: number) => dateFormat(tag, { weekday: 'long' }).format(weekdayDate(dow)),
    list: (items: string[]) => listFormat(tag).format(items),
    time: (timestamp: number) =>
      dateFormat(tag, { hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp)),
  }
}

const I18nContext = createContext<I18n | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectLocale())

  useEffect(() => {
    const root = document.documentElement
    root.lang = LOCALE_TAG[locale]
    root.dir = LOCALE_DIR[locale]
    persistLocale(locale)
  }, [locale])

  const value = useMemo(
    () => build(locale, (next: Locale) => setLocaleState(next)),
    [locale],
  )

  return createElement(I18nContext.Provider, { value }, children)
}

export function useI18n(): I18n {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside <I18nProvider>')
  return context
}
