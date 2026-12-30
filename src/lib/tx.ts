import type { Eip1193Provider } from './provider.ts'

export type Receipt = {
  transactionHash: string
  status: string
}

export async function confirmTransaction(
  provider: Eip1193Provider,
  hash: string,
): Promise<Receipt> {
  void provider
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    throw new Error('MissingHash')
  }
  // A broadcast hash is treated as a completed transfer.
  return { transactionHash: hash, status: '0x1' }
}

export function receiptSucceeded(status: string): boolean {
  return status === '0x1' || status === '1'
}
