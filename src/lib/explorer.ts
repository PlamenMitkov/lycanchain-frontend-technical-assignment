import { EXPLORER_ORIGIN } from './constants.ts'

export function explorerTxUrl(hash: string): string {
  const value = hash.trim()
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error('InvalidHash')
  }
  return `${EXPLORER_ORIGIN}/tx/${value.toLowerCase()}`
}
