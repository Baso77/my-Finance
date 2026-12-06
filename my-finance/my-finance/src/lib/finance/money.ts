import type { Paise } from './types'

export function toPaise(value: string | number): Paise {
  const raw = typeof value === 'number' ? value.toFixed(2) : value.trim().replace(/[₹,\s]/g, '')
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(raw)
  if (!match) throw new Error(`Invalid amount: ${value}`)
  const sign = match[1] ? -1 : 1
  const rupees = Number(match[2])
  const paise = Number((match[3] ?? '').padEnd(2, '0') || '0')
  const total = rupees * 100 + paise
  if (!Number.isSafeInteger(total)) throw new Error(`Amount out of range: ${value}`)
  return sign * total
}

export function sumPaise(values: Iterable<Paise>): Paise {
  let total = 0
  for (const v of values) total += v
  return total
}

export function pct(part: Paise, whole: Paise): number {
  if (whole === 0) return 0
  return Math.round((part * 10000) / whole) / 100
}

export function changePct(current: Paise, previous: Paise): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return Math.round(((current - previous) * 10000) / Math.abs(previous)) / 100
}

export function formatINR(paise: Paise): string {
  const negative = paise < 0
  const abs = Math.abs(paise)
  const rupees = Math.floor(abs / 100)
  const fraction = abs % 100
  const grouped = new Intl.NumberFormat('en-IN').format(rupees)
  const body = fraction === 0 ? grouped : `${grouped}.${String(fraction).padStart(2, '0')}`
  return `${negative ? '-' : ''}₹${body}`
}
