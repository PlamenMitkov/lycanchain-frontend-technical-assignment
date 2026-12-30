const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

export function assertRecipient(recipient: string, sender: string): string {
  const value = recipient.trim()
  if (!ADDRESS_PATTERN.test(value)) {
    throw new Error('InvalidAddress')
  }
  if (value.toLowerCase() === ZERO_ADDRESS) {
    throw new Error('ZeroAddress')
  }
  if (value.toLowerCase() === sender.trim().toLowerCase()) {
    throw new Error('SelfTransfer')
  }
  return value
}
