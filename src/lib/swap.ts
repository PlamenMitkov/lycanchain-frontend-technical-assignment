const OMEGA_PER_LYC = 2n
const DECIMAL_GAP = 12n

export function quoteOmegaOut(lycWei: bigint): bigint {
  if (lycWei <= 0n) {
    throw new Error('InvalidAmount')
  }
  const quoted = (lycWei * OMEGA_PER_LYC) / 10n ** DECIMAL_GAP
  if (quoted === 0n) {
    throw new Error('QuoteTooSmall')
  }
  return quoted
}

export function minReceived(quote: bigint, slippageBps: number): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > 500) {
    throw new Error('InvalidSlippage')
  }
  if (quote <= 0n) {
    throw new Error('InvalidAmount')
  }
  return (quote * BigInt(10_000 - slippageBps)) / 10_000n
}
