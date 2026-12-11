/**
 * Catalog check: every locale complete, every placeholder agreed, every key the
 * code asks for present. Run with `npm run i18n:check`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { MESSAGE_KEYS, messages } from '../src/locales/catalog'

const LOCALES = ['en', 'fr', 'ar'] as const
const LOCALE_NAMES: Record<string, string> = { en: 'English', fr: 'French', ar: 'Arabic' }

/** Same word in the target language — not a missed translation. */
const SAME_BY_DESIGN = new Set([
  'common.dash',
  'common.csv',
  'common.tsv',
  'checks.missing',
  'nav.sections',
  'metrics.min',
  'metrics.notes',
  'cal.dayAria',
  'table.shifts',
  'table.total',
  'field.auto',
  'field.exact',
  'severity.note',
  'severity.info',
  'export.total',
])

/** Keys the code builds at runtime, e.g. `scenario.${id}.name`. */
const DYNAMIC_PREFIXES = ['scenario.']

const failures: string[] = []
const warnings: string[] = []

function matchBrace(text: string, start: number): number {
  let depth = 0
  for (let i = start; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1
    else if (text[i] === '}') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

/** Split on commas that are not inside braces. */
function splitTop(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of text) {
    if (char === '{') depth += 1
    if (char === '}') depth -= 1
    if (char === ',' && depth === 0) {
      parts.push(current)
      current = ''
      continue
    }
    current += char
  }
  parts.push(current)
  return parts
}

/** The body of each `key {body}` branch in a plural/select argument. */
function branchBodies(text: string): string[] {
  const bodies: string[] = []
  let i = 0
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i += 1
    let nameEnd = i
    while (nameEnd < text.length && !/[\s{]/.test(text[nameEnd])) nameEnd += 1
    while (nameEnd < text.length && /\s/.test(text[nameEnd])) nameEnd += 1
    if (text[nameEnd] !== '{') break
    const end = matchBrace(text, nameEnd)
    if (end === -1) break
    bodies.push(text.slice(nameEnd + 1, end))
    i = end + 1
  }
  return bodies
}

/** Placeholders in argument position only, so branch text is never mistaken for one. */
function placeholders(template: string): string[] {
  const found = new Set<string>()
  const walk = (text: string) => {
    let i = 0
    while (i < text.length) {
      const open = text.indexOf('{', i)
      if (open === -1) return
      const end = matchBrace(text, open)
      if (end === -1) return
      const parts = splitTop(text.slice(open + 1, end))
      if (parts.length === 1) {
        const name = parts[0].trim()
        if (/^[a-zA-Z0-9_]+$/.test(name)) found.add(name)
      } else if (parts.length >= 3) {
        for (const body of branchBodies(parts.slice(2).join(','))) walk(body)
      }
      i = end + 1
    }
  }
  walk(template)
  return [...found].sort()
}

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walkFiles(path, out)
    else if (/\.(ts|tsx)$/.test(path)) out.push(path)
  }
  return out
}

const keySet = new Set<string>(MESSAGE_KEYS)

// 1. Every locale carries every key, and no key is empty.
for (const locale of LOCALES) {
  const catalog = messages[locale] as Record<string, string | undefined>
  for (const key of MESSAGE_KEYS) {
    const value = catalog[key]
    if (value === undefined) failures.push(`${locale}: missing key "${key}"`)
    else if (value.trim() === '') failures.push(`${locale}: empty value for "${key}"`)
  }
  for (const key of Object.keys(catalog)) {
    if (!keySet.has(key)) warnings.push(`${locale}: key "${key}" is not in the source locale`)
  }
}

// 2. Placeholders agree across locales, so no translation drops a value.
for (const key of MESSAGE_KEYS) {
  const source = placeholders(messages.en[key])
  for (const locale of LOCALES.slice(1)) {
    const target = placeholders(messages[locale][key])
    const missing = source.filter((name) => !target.includes(name))
    const extra = target.filter((name) => !source.includes(name))
    if (missing.length) failures.push(`${locale}: "${key}" is missing {${missing.join(', ')}}`)
    if (extra.length) failures.push(`${locale}: "${key}" uses unknown {${extra.join(', ')}}`)
  }
}

// 3. Every t('...') / msg('...') in the code exists in the catalog, and every
//    key is reached — literally, or through a documented runtime prefix.
const used = new Set<string>()
const sources: string[] = []
for (const file of walkFiles('src')) {
  const source = readFileSync(file, 'utf8')
  sources.push(source)
  for (const match of source.matchAll(/\b(?:t|msg)\(\s*'([^']+)'/g)) {
    used.add(match[1])
    if (!keySet.has(match[1])) failures.push(`${file}: t('${match[1]}') has no catalog entry`)
  }
  // keys held in maps and ternaries, e.g. `key: 'warn.uncovered'`
  for (const match of source.matchAll(/'((?:[a-z][a-zA-Z0-9]*\.)+[a-zA-Z0-9.]+)'/g)) {
    if (keySet.has(match[1])) used.add(match[1])
  }
}
const allSource = sources.join('\n')
for (const key of MESSAGE_KEYS) {
  if (!DYNAMIC_PREFIXES.some((prefix) => key.startsWith(prefix))) continue
  const base = key.split('.')[0]
  if (allSource.includes(`${base}.\${`)) used.add(key)
}

// 4. Report likely untranslated strings, as a nudge, not a gate.
for (const key of MESSAGE_KEYS) {
  if (SAME_BY_DESIGN.has(key)) continue
  const english = messages.en[key]
  if (!/[A-Za-z]{4,}/.test(english)) continue
  for (const locale of LOCALES.slice(1)) {
    if (messages[locale][key] === english) {
      warnings.push(`${locale}: "${key}" is identical to English — check it was translated`)
    }
  }
}

const unused = MESSAGE_KEYS.filter((key) => !used.has(key))

console.log(`catalog: ${MESSAGE_KEYS.length} keys × ${LOCALES.length} locales`)
console.log(`reached from src/: ${used.size} keys, ${unused.length} unused`)
if (unused.length) console.log(`unused: ${unused.join(', ')}`)
for (const warning of warnings) console.log(`WARN  ${warning}`)

if (failures.length) {
  for (const failure of failures) console.log(`FAIL  ${failure}`)
  console.log(`\n${failures.length} catalog check(s) failed`)
  process.exit(1)
}

if (unused.length) {
  console.log(`\nFAIL  ${unused.length} catalog key(s) are never rendered`)
  process.exit(1)
}

console.log(`\nPASS  every locale is complete, ${LOCALES.map((l) => LOCALE_NAMES[l]).join(', ')}`)
