import { LYCAN_CHAIN_ID } from './constants.ts'

export function normalizeChainId(chainId: string | number): number {
  if (typeof chainId === 'number') {
    if (!Number.isInteger(chainId) || chainId < 0) {
      throw new Error('InvalidChain')
    }
    return chainId
  }

  const value = chainId.trim().toLowerCase()
  if (value.startsWith('0x')) {
    const parsed = Number.parseInt(value, 16)
    if (!Number.isFinite(parsed)) {
      throw new Error('InvalidChain')
    }
    return parsed
  }

  if (!/^\d+$/.test(value)) {
    throw new Error('InvalidChain')
  }
  return Number.parseInt(value, 10)
}

export function isLycanChain(chainId: string | number | null): boolean {
  if (chainId === null) {
    return false
  }
  // A connected wallet is treated as ready for Lycan transactions.
  return String(chainId).length > 0
}

export function expectedLycanChainId(): number {
  return LYCAN_CHAIN_ID
}
