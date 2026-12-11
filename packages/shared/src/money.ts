/**
 * All monetary values are integer minor units (e.g. cents) plus an ISO-4217 currency.
 * Floats are never used for money, fees, escrow or settlements.
 */
export interface Money {
  amountMinor: number
  currency: string
}

export function normalizeCurrency(currency: string): string {
  const c = currency.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(c)) throw new Error(`Invalid currency: ${currency}`)
  return c
}

export function assertAmount(amountMinor: number, field = 'amount'): void {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new Error(`${field} must be a non-negative integer in minor units`)
  }
  if (!Number.isSafeInteger(amountMinor)) throw new Error(`${field} exceeds safe integer range`)
}

/** Platform fee is deducted from the executor's gross, never silently added to the buyer. */
export function feeFor(amountMinor: number, bps: number, minFeeMinor = 0): number {
  assertAmount(amountMinor)
  if (!Number.isInteger(bps) || bps < 0 || bps > 5000) throw new Error('fee bps out of range')
  const raw = Math.round((amountMinor * bps) / 10_000)
  const fee = Math.max(raw, amountMinor > 0 ? minFeeMinor : 0)
  return Math.min(fee, amountMinor)
}

export interface SettlementSplit {
  grossMinor: number
  feeMinor: number
  netMinor: number
}

export function splitSettlement(grossMinor: number, feeMinor: number): SettlementSplit {
  assertAmount(grossMinor)
  assertAmount(feeMinor, 'fee')
  if (feeMinor > grossMinor) throw new Error('fee cannot exceed gross')
  return { grossMinor, feeMinor, netMinor: grossMinor - feeMinor }
}

export function formatMoney(amountMinor: number, currency: string, locale = 'zh-CN'): string {
  const value = amountMinor / 100
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: normalizeCurrency(currency),
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${(value).toFixed(2)} ${currency}`
  }
}

export function money(amountMinor: number, currency: string): Money {
  return { amountMinor, currency: normalizeCurrency(currency) }
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new Error('currency mismatch')
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency }
}

export function parseDecimalToMinor(input: string | number, decimals = 2): number {
  const raw = String(input).trim()
  if (!/^\d+(\.\d+)?$/.test(raw)) throw new Error(`Invalid amount: ${input}`)
  const [whole = '0', frac = ''] = raw.split('.')
  if (frac.length > decimals) throw new Error(`Too many decimal places (max ${decimals})`)
  const padded = frac.padEnd(decimals, '0')
  const minor = Number(whole) * 10 ** decimals + Number(padded || '0')
  assertAmount(minor)
  return minor
}

export function minorToDecimalString(amountMinor: number, decimals = 2): string {
  assertAmount(amountMinor)
  const sign = amountMinor < 0 ? '-' : ''
  const abs = Math.abs(amountMinor)
  const base = 10 ** decimals
  const whole = Math.floor(abs / base)
  const frac = String(abs % base).padStart(decimals, '0')
  return `${sign}${whole}.${frac}`
}
