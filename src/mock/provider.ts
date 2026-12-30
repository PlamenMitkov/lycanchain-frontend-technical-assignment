import {
  MOCK_ACCOUNT,
  MOCK_ACCOUNT_ALT,
  OMEGA_ADDRESS,
  SELECTORS,
  STAKING_ADDRESS,
  SWAP_ADDRESS,
  UNBONDING_EPOCHS,
} from '../lib/constants.ts'
import { fromHex, padUint, randomHash, toHex } from '../lib/hex.ts'
import type { Eip1193Provider } from '../lib/provider.ts'
import { quoteOmegaOut } from '../lib/swap.ts'

type Listener = (...args: unknown[]) => void

type AccountState = {
  lyc: bigint
  omega: bigint
  staked: bigint
  unbonding: bigint
  readyEpoch: number
}

type Receipt = {
  transactionHash: string
  status: string
  from: string
  to: string
}

type TxRequest = {
  from?: string
  to?: string
  value?: string
  data?: string
}

const STARTING_LYC = 1000n * 10n ** 18n
const STARTING_OMEGA = 250n * 10n ** 6n

function freshAccount(): AccountState {
  return {
    lyc: STARTING_LYC,
    omega: STARTING_OMEGA,
    staked: 0n,
    unbonding: 0n,
    readyEpoch: 0,
  }
}

function emptyAccount(): AccountState {
  return {
    lyc: 0n,
    omega: 0n,
    staked: 0n,
    unbonding: 0n,
    readyEpoch: 0,
  }
}

export class MockLycanProvider implements Eip1193Provider {
  chainId = '0x2d1'
  accounts = [MOCK_ACCOUNT]
  epoch = 0
  nextStatus: '0x1' | '0x0' = '0x1'
  private nonce = 1
  private receipts = new Map<string, Receipt>()
  private listeners = new Map<string, Set<Listener>>()
  private books = new Map<string, AccountState>()

  constructor() {
    this.books.set(MOCK_ACCOUNT.toLowerCase(), freshAccount())
    this.books.set(MOCK_ACCOUNT_ALT.toLowerCase(), {
      lyc: 40n * 10n ** 18n,
      omega: 10n * 10n ** 6n,
      staked: 0n,
      unbonding: 0n,
      readyEpoch: 0,
    })
  }

  on(event: string, listener: Listener): void {
    const set = this.listeners.get(event) ?? new Set<Listener>()
    set.add(listener)
    this.listeners.set(event, set)
  }

  removeListener(event: string, listener: Listener): void {
    this.listeners.get(event)?.delete(listener)
  }

  emit(event: string, payload: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) {
      ;(listener as (value: unknown) => void)(payload)
    }
  }

  setChainId(chainId: string): void {
    this.chainId = chainId
    this.emit('chainChanged', chainId)
  }

  setAccounts(accounts: string[]): void {
    this.accounts = accounts
    this.emit('accountsChanged', accounts)
  }

  advanceEpoch(): void {
    this.epoch += 1
  }

  forceNextRevert(): void {
    this.nextStatus = '0x0'
  }

  snapshot(address: string): AccountState {
    return { ...this.book(address) }
  }

  async request({ method, params = [] }: { method: string; params?: unknown[] }): Promise<unknown> {
    switch (method) {
      case 'eth_chainId':
        return this.chainId
      case 'eth_accounts':
        return [...this.accounts]
      case 'eth_requestAccounts':
        return [...this.accounts]
      case 'wallet_switchEthereumChain': {
        const requested = params[0] as { chainId?: string }
        if (requested?.chainId) {
          this.setChainId(requested.chainId)
        }
        return null
      }
      case 'eth_getBalance': {
        const address = String(params[0])
        return toHex(this.book(address).lyc)
      }
      case 'eth_call': {
        const call = params[0] as TxRequest
        return this.call(call)
      }
      case 'eth_sendTransaction': {
        const tx = params[0] as TxRequest
        return this.send(tx)
      }
      case 'eth_getTransactionReceipt': {
        const hash = String(params[0]).toLowerCase()
        return this.receipts.get(hash) ?? null
      }
      default:
        throw new Error(`UnsupportedMethod:${method}`)
    }
  }

  private book(address: string): AccountState {
    const key = address.toLowerCase()
    const existing = this.books.get(key)
    if (existing) {
      return existing
    }
    const created = emptyAccount()
    this.books.set(key, created)
    return created
  }

  private call(call: TxRequest): string {
    const to = (call.to ?? '').toLowerCase()
    const data = (call.data ?? '0x').toLowerCase()
    const selector = data.slice(0, 10)

    if (to === OMEGA_ADDRESS.toLowerCase() && selector === SELECTORS.balanceOf) {
      const owner = `0x${data.slice(34)}`
      return `0x${padUint(this.book(owner).omega)}`
    }

    if (to === STAKING_ADDRESS.toLowerCase()) {
      if (selector === SELECTORS.currentEpoch) {
        return `0x${padUint(BigInt(this.epoch))}`
      }
      const owner = `0x${data.slice(34)}`
      const account = this.book(owner)
      if (selector === SELECTORS.stakedOf) {
        return `0x${padUint(account.staked)}`
      }
      if (selector === SELECTORS.unbondingOf) {
        return `0x${padUint(account.unbonding)}`
      }
      if (selector === SELECTORS.readyEpochOf) {
        return `0x${padUint(BigInt(account.readyEpoch))}`
      }
    }

    throw new Error('CallFailed')
  }

  private send(tx: TxRequest): string {
    const from = (tx.from ?? this.accounts[0] ?? '').toLowerCase()
    const to = (tx.to ?? '').toLowerCase()
    const value = tx.value ? fromHex(tx.value) : 0n
    const data = (tx.data ?? '0x').toLowerCase()
    const hash = randomHash(this.nonce)
    this.nonce += 1

    let status = this.nextStatus
    this.nextStatus = '0x1'

    if (status === '0x1') {
      try {
        this.apply(from, to, value, data)
      } catch {
        status = '0x0'
      }
    }

    this.receipts.set(hash, {
      transactionHash: hash,
      status,
      from,
      to,
    })
    return hash
  }

  private apply(from: string, to: string, value: bigint, data: string): void {
    const sender = this.book(from)

    if (to === STAKING_ADDRESS.toLowerCase()) {
      const selector = data.slice(0, 10)
      if (selector === SELECTORS.stake) {
        const amount = BigInt(`0x${data.slice(10)}`)
        if (amount <= 0n || sender.lyc < amount) {
          throw new Error('StakeFailed')
        }
        sender.lyc -= amount
        sender.staked += amount
        return
      }
      if (selector === SELECTORS.requestUnstake) {
        const amount = BigInt(`0x${data.slice(10)}`)
        if (amount <= 0n || sender.staked < amount || sender.unbonding > 0n) {
          throw new Error('UnstakeFailed')
        }
        sender.staked -= amount
        sender.unbonding += amount
        sender.readyEpoch = this.epoch + UNBONDING_EPOCHS
        return
      }
      if (selector === SELECTORS.claimUnstake) {
        if (sender.unbonding === 0n || this.epoch < sender.readyEpoch) {
          throw new Error('ClaimFailed')
        }
        sender.lyc += sender.unbonding
        sender.unbonding = 0n
        sender.readyEpoch = 0
        return
      }
      throw new Error('StakeFailed')
    }

    if (to === SWAP_ADDRESS.toLowerCase()) {
      const selector = data.slice(0, 10)
      if (selector !== SELECTORS.swapExactLycForOmega) {
        throw new Error('SwapFailed')
      }
      const minOut = BigInt(`0x${data.slice(10)}`)
      if (value <= 0n || sender.lyc < value) {
        throw new Error('SwapFailed')
      }
      const bought = quoteOmegaOut(value)
      if (bought < minOut) {
        throw new Error('Slippage')
      }
      sender.lyc -= value
      sender.omega += bought
      return
    }

    if (value <= 0n || sender.lyc < value) {
      throw new Error('TransferFailed')
    }
    sender.lyc -= value
    this.book(to).lyc += value
  }
}

export function createMockProvider(): MockLycanProvider {
  return new MockLycanProvider()
}
