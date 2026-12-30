const AMOUNT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/

function assertDecimals(decimals: number): void {
  if (!Number.isSafeInteger(decimals) || decimals < 0) {
    throw new Error('InvalidDecimals')
  }
}

export function parseTokenAmount(input: string, decimals: number): bigint {
  assertDecimals(decimals)
  const value = input.trim()
  if (!AMOUNT_PATTERN.test(value)) {
    throw new Error('InvalidAmount')
  }

  const [whole, fraction = ''] = value.split('.')
  if (fraction.length > decimals) {
    throw new Error('InvalidAmount')
  }

  const padded = fraction.padEnd(decimals, '0')
  const raw = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || '0')
  if (raw === 0n) {
    throw new Error('InvalidAmount')
  }
  return raw
}

export function formatTokenAmount(value: bigint, decimals: number): string {
  assertDecimals(decimals)
  if (value < 0n) {
    throw new Error('InvalidAmount')
  }
  const base = 10n ** BigInt(decimals)
  const whole = value / base
  const fraction = (value % base).toString().padStart(decimals, '0').replace(/0+$/, '')
  return fraction.length > 0 ? `${whole.toString()}.${fraction}` : whole.toString()
}
