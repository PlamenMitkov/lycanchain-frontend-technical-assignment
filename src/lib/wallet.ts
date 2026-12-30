import type { Eip1193Provider } from './provider.ts'

export type WalletState = {
  account: string | null
  chainId: string | null
}

type Listener = (state: WalletState) => void

export function createWalletSession(provider: Eip1193Provider) {
  let state: WalletState = { account: null, chainId: null }
  const listeners = new Set<Listener>()

  function emit() {
    for (const listener of listeners) {
      listener(state)
    }
  }

  return {
    getState(): WalletState {
      return state
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async connect(): Promise<WalletState> {
      const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[]
      const chainId = (await provider.request({ method: 'eth_chainId' })) as string
      state = {
        account: accounts[0] ?? null,
        chainId,
      }
      emit()
      return state
    },
    disconnect(): void {
      state = { account: null, chainId: null }
      emit()
    },
  }
}
