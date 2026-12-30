export function toHex(value: bigint): string {
  return `0x${value.toString(16)}`
}

export function fromHex(value: string): bigint {
  return BigInt(value)
}

export function padAddress(address: string): string {
  return address.toLowerCase().replace(/^0x/, '').padStart(64, '0')
}

export function padUint(value: bigint): string {
  return value.toString(16).padStart(64, '0')
}

export function encodeCall(selector: string, words: string[] = []): string {
  return `${selector}${words.join('')}`
}

export function readUint(data: string): bigint {
  return BigInt(data)
}

export function randomHash(seed: number): string {
  const body = seed.toString(16).padStart(64, '0')
  return `0x${body.slice(-64)}`
}
