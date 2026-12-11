/**
 * A small ICU subset, kept free of React so headless callers (the export
 * helpers, the stress suite) can format messages too.
 *   {name}   {count, plural, one {…} other {…}}   {kind, select, a {…} other {…}}
 */

export type FormatParams = Record<string, string | number>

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

function findBranch(branches: string, key: string): string | undefined {
  let i = 0
  while (i < branches.length) {
    while (i < branches.length && /\s/.test(branches[i])) i += 1
    if (i >= branches.length) return undefined
    let nameEnd = i
    while (nameEnd < branches.length && !/[\s{]/.test(branches[nameEnd])) nameEnd += 1
    const name = branches.slice(i, nameEnd)
    while (nameEnd < branches.length && /\s/.test(branches[nameEnd])) nameEnd += 1
    if (branches[nameEnd] !== '{') return undefined
    const end = matchBrace(branches, nameEnd)
    if (end === -1) return undefined
    if (name === key) return branches.slice(nameEnd + 1, end)
    i = end + 1
  }
  return undefined
}

export function formatMessage(template: string, params: FormatParams, tag: string): string {
  return render(template, params, tag)
}

function render(text: string, params: FormatParams, tag: string): string {
  let out = ''
  let i = 0
  while (i < text.length) {
    const open = text.indexOf('{', i)
    if (open === -1) {
      out += text.slice(i)
      break
    }
    out += text.slice(i, open)
    const end = matchBrace(text, open)
    if (end === -1) {
      out += text.slice(open)
      break
    }
    out += evaluate(text.slice(open + 1, end), params, tag)
    i = end + 1
  }
  return out
}

function evaluate(body: string, params: FormatParams, tag: string): string {
  const comma = body.indexOf(',')
  if (comma === -1) {
    const value = params[body.trim()]
    return value === undefined ? '' : String(value)
  }
  const name = body.slice(0, comma).trim()
  const rest = body.slice(comma + 1)
  const kindEnd = rest.indexOf(',')
  if (kindEnd === -1) return ''
  const kind = rest.slice(0, kindEnd).trim()
  const branches = rest.slice(kindEnd + 1)
  const value = params[name]

  if (kind === 'plural') {
    const count = Number(value ?? 0)
    const form = new Intl.PluralRules(tag).select(count)
    const branch = findBranch(branches, form) ?? findBranch(branches, 'other')
    if (branch === undefined) return ''
    return render(branch, params, tag).replace(/#/g, new Intl.NumberFormat(tag).format(count))
  }
  if (kind === 'select') {
    const branch = findBranch(branches, String(value ?? 'other')) ?? findBranch(branches, 'other')
    return branch === undefined ? '' : render(branch, params, tag)
  }
  return ''
}
