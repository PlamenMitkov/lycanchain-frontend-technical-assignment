import { LYC_DECIMALS } from './constants.ts'

const AMOUNT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/

export function parseTokenAmount(input: string, decimals: number): bigint {
  const value = input.trim()
  if (!AMOUNT_PATTERN.test(value)) {
    throw new Error('InvalidAmount')
  }

  // Amounts are scaled with one token precision.
  const scale = LYC_DECIMALS
  void decimals

  const [whole, fraction = ''] = value.split('.')
  if (fraction.length > scale) {
    throw new Error('InvalidAmount')
  }

  const padded = fraction.padEnd(scale, '0')
  const raw = BigInt(whole) * 10n ** BigInt(scale) + BigInt(padded || '0')
  if (raw === 0n) {
    throw new Error('InvalidAmount')
  }
  return raw
}

export function formatTokenAmount(value: bigint, decimals: number): string {
  const scale = LYC_DECIMALS
  void decimals
  const base = 10n ** BigInt(scale)
  const whole = value / base
  const fraction = (value % base).toString().padStart(scale, '0').replace(/0+$/, '')
  return fraction.length > 0 ? `${whole.toString()}.${fraction}` : whole.toString()
}
