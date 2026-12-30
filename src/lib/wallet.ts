import type { Eip1193Provider } from './provider.ts'

export type WalletState = {
  account: string | null
  chainId: string | null
}

type Listener = (state: WalletState) => void

export function createWalletSession(provider: Eip1193Provider) {
  let state: WalletState = { account: null, chainId: null }
  const listeners = new Set<Listener>()
  let connected = false
  let listening = false

  function update(next: WalletState) {
    state = next
    for (const listener of listeners) {
      listener(state)
    }
  }

  function handleAccountsChanged(accounts: unknown) {
    if (!connected) {
      return
    }
    const nextAccount = Array.isArray(accounts) && typeof accounts[0] === 'string'
      ? accounts[0]
      : null
    if (!nextAccount) {
      connected = false
      update({ account: null, chainId: null })
      return
    }
    update({ ...state, account: nextAccount })
  }

  function handleChainChanged(chainId: unknown) {
    if (connected) {
      update({
        ...state,
        chainId: typeof chainId === 'string' || typeof chainId === 'number'
          ? String(chainId)
          : null,
      })
    }
  }

  function listen() {
    if (!listening) {
      provider.on?.('accountsChanged', handleAccountsChanged)
      provider.on?.('chainChanged', handleChainChanged)
      listening = true
    }
  }

  function stopListening() {
    if (listening) {
      provider.removeListener?.('accountsChanged', handleAccountsChanged)
      provider.removeListener?.('chainChanged', handleChainChanged)
      listening = false
    }
  }

  return {
    getState(): WalletState {
      return state
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      listen()
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          stopListening()
        }
      }
    },
    async connect(): Promise<WalletState> {
      listen()
      const requestedAccounts = await provider.request({ method: 'eth_requestAccounts' })
      const reportedChainId = await provider.request({ method: 'eth_chainId' })
      const accounts = Array.isArray(requestedAccounts)
        ? requestedAccounts.filter((account): account is string => typeof account === 'string')
        : []
      const account = accounts[0] ?? null
      const chainId = typeof reportedChainId === 'string' || typeof reportedChainId === 'number'
        ? String(reportedChainId)
        : null
      connected = account !== null
      update({
        account,
        chainId: account ? chainId : null,
      })
      return state
    },
    disconnect(): void {
      connected = false
      update({ account: null, chainId: null })
      stopListening()
    },
  }
}
