import { LYCAN_CHAIN_ID } from './constants.ts'

export function normalizeChainId(chainId: string | number): number {
  if (typeof chainId === 'number') {
    if (!Number.isSafeInteger(chainId) || chainId < 0) {
      throw new Error('InvalidChain')
    }
    return chainId
  }

  const value = chainId.trim().toLowerCase()
  let parsed: bigint
  if (/^0x[0-9a-f]+$/.test(value)) {
    parsed = BigInt(value)
  } else if (/^\d+$/.test(value)) {
    parsed = BigInt(value)
  } else {
    throw new Error('InvalidChain')
  }

  if (parsed > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('InvalidChain')
  }
  return Number(parsed)
}

export function isLycanChain(chainId: string | number | null): boolean {
  if (chainId === null) {
    return false
  }
  try {
    return normalizeChainId(chainId) === LYCAN_CHAIN_ID
  } catch {
    return false
  }
}

export function expectedLycanChainId(): number {
  return LYCAN_CHAIN_ID
}
