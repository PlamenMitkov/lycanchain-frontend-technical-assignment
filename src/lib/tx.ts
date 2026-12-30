import type { Eip1193Provider } from './provider.ts'

export type Receipt = {
  transactionHash: string
  status: string | number
}

export type ConfirmationOptions = {
  pollIntervalMs?: number
  timeoutMs?: number
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

export async function confirmTransaction(
  provider: Eip1193Provider,
  hash: string,
  options: ConfirmationOptions = {},
): Promise<Receipt> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    throw new Error('MissingHash')
  }

  const pollIntervalMs = options.pollIntervalMs ?? 1_000
  const timeoutMs = options.timeoutMs ?? 300_000
  const deadline = Date.now() + timeoutMs

  while (Date.now() <= deadline) {
    const receipt = await provider.request({
      method: 'eth_getTransactionReceipt',
      params: [hash],
    })
    if (receipt !== null) {
      if (typeof receipt !== 'object' || !('status' in receipt)) {
        throw new Error('InvalidReceipt')
      }
      const status = receipt.status
      if (typeof status !== 'string' && typeof status !== 'number') {
        throw new Error('InvalidReceipt')
      }
      if (!receiptSucceeded(status)) {
        throw new Error('TransactionReverted')
      }
      return {
        transactionHash: 'transactionHash' in receipt && typeof receipt.transactionHash === 'string'
          ? receipt.transactionHash
          : hash,
        status,
      }
    }
    if (pollIntervalMs > 0) {
      await sleep(Math.min(pollIntervalMs, Math.max(0, deadline - Date.now())))
    }
  }
  throw new Error('TransactionReceiptTimeout')
}

export function receiptSucceeded(status: string | number): boolean {
  return status === '0x1' || status === '1' || status === 1
}
