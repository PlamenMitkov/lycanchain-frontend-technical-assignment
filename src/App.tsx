import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  claimUnstake,
  loadSnapshot,
  requestUnstake,
  stakeLyc,
  swapLycForOmega,
  switchToLycan,
  transferLyc,
  type DeskSnapshot,
} from './lib/desk.ts'
import { isLycanChain, normalizeChainId } from './lib/chain.ts'
import { explorerTxUrl } from './lib/explorer.ts'
import { quoteOmegaOut, minReceived } from './lib/swap.ts'
import { parseTokenAmount, formatTokenAmount } from './lib/amounts.ts'
import { LYC_DECIMALS, OMEGA_DECIMALS } from './lib/constants.ts'
import { createWalletSession } from './lib/wallet.ts'
import { createMockProvider, type MockLycanProvider } from './mock/provider.ts'
import type { Eip1193Provider } from './lib/provider.ts'

const EMPTY_SNAPSHOT: DeskSnapshot = {
  lyc: '0',
  omega: '0',
  staked: '0',
  unbonding: '0',
  readyEpoch: 0,
  currentEpoch: 0,
  claimable: false,
}

function deskProvider(): { provider: Eip1193Provider; mock: MockLycanProvider | null } {
  const injected = new URLSearchParams(window.location.search).get('wallet') === 'injected'
  const ethereum = (window as Window & { ethereum?: Eip1193Provider }).ethereum
  if (injected && ethereum) {
    return { provider: ethereum, mock: null }
  }
  const mock = createMockProvider()
  return { provider: mock, mock }
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return 'Request failed'
}

export default function App() {
  const { provider, mock } = useMemo(() => deskProvider(), [])
  const session = useMemo(() => createWalletSession(provider), [provider])
  const [wallet, setWallet] = useState(session.getState())
  const [snapshot, setSnapshot] = useState<DeskSnapshot>(EMPTY_SNAPSHOT)
  const [recipient, setRecipient] = useState('0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359')
  const [transferAmount, setTransferAmount] = useState('1.5')
  const [stakeAmount, setStakeAmount] = useState('10')
  const [unstakeAmount, setUnstakeAmount] = useState('4')
  const [swapAmount, setSwapAmount] = useState('2')
  const [slippage, setSlippage] = useState('50')
  const [status, setStatus] = useState('Connect the Lycan wallet to load balances.')
  const [txHash, setTxHash] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => session.subscribe((next) => {
    setWallet(next)
    setSnapshot(EMPTY_SNAPSHOT)
  }), [session])

  useEffect(() => {
    let cancelled = false
    if (!wallet.account || !isLycanChain(wallet.chainId)) {
      return
    }

    void loadSnapshot(provider, wallet.account)
      .then((next) => {
        if (!cancelled) {
          setSnapshot(next)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setStatus(errorMessage(error))
        }
      })

    return () => {
      cancelled = true
    }
  }, [provider, wallet.account, wallet.chainId])

  async function refresh() {
    const current = session.getState()
    if (!current.account || !isLycanChain(current.chainId)) {
      setSnapshot(EMPTY_SNAPSHOT)
      return
    }
    setSnapshot(await loadSnapshot(provider, current.account))
  }

  async function run(action: () => Promise<string | void>, success: string) {
    setBusy(true)
    setTxHash(null)
    try {
      const hash = await action()
      if (typeof hash === 'string') {
        setTxHash(hash)
      }
      await refresh()
      setStatus(success)
    } catch (error) {
      setStatus(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const connected = Boolean(wallet.account)
  const onLycan = wallet.chainId !== null && isLycanChain(wallet.chainId)
  let chainLabel = '—'
  if (wallet.chainId) {
    try {
      chainLabel = String(normalizeChainId(wallet.chainId))
    } catch {
      chainLabel = wallet.chainId
    }
  }

  let quoteLabel = '—'
  let minLabel = '—'
  try {
    const quote = quoteOmegaOut(parseTokenAmount(swapAmount, LYC_DECIMALS))
    const minOut = minReceived(quote, Number(slippage))
    quoteLabel = formatTokenAmount(quote, OMEGA_DECIMALS)
    minLabel = formatTokenAmount(minOut, OMEGA_DECIMALS)
  } catch {
    quoteLabel = '—'
    minLabel = '—'
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-amber-200/80">LycanChain</p>
          <h1 className="mt-2 text-3xl font-semibold text-white sm:text-4xl">Lycan Desk</h1>
          <p className="mt-2 max-w-xl text-sm text-stone-300">
            Transfer LYC, stake with a two-epoch unbond, and swap into OMEGA on Lycan Mainnet.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {connected ? (
            <button
              className="rounded-full border border-white/15 px-4 py-2 text-sm"
              onClick={() => {
                session.disconnect()
                setSnapshot(EMPTY_SNAPSHOT)
                setTxHash(null)
                setStatus('Wallet disconnected.')
              }}
            >
              Disconnect
            </button>
          ) : (
            <button
              className="rounded-full bg-amber-500 px-4 py-2 text-sm font-medium text-stone-950"
              onClick={() =>
                run(async () => {
                  await session.connect()
                }, 'Wallet connected.')
              }
            >
              Connect wallet
            </button>
          )}
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs uppercase tracking-wide text-stone-400">Account</p>
          <p className="mt-2 text-lg">{wallet.account ? shortAddress(wallet.account) : 'Not connected'}</p>
        </article>
        <article className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs uppercase tracking-wide text-stone-400">Chain</p>
          <p className="mt-2 text-lg">{chainLabel}</p>
        </article>
        <article className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs uppercase tracking-wide text-stone-400">Epoch</p>
          <p className="mt-2 text-lg">{connected ? snapshot.currentEpoch : '—'}</p>
        </article>
      </section>

      {connected && !onLycan ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p>This desk only sends transactions on Lycan Mainnet, chain 721.</p>
          <button className="rounded-full bg-amber-500 px-4 py-2 text-sm font-medium text-stone-950" onClick={() => run(() => switchToLycan(provider), 'Requested Lycan Mainnet.')}>
            Switch to Lycan
          </button>
        </div>
      ) : null}

      {connected ? (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Balance label="LYC" value={snapshot.lyc} />
          <Balance label="OMEGA" value={snapshot.omega} />
          <Balance label="Staked" value={snapshot.staked} />
          <Balance label="Unbonding" value={snapshot.unbonding} />
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-white/15 p-6 text-stone-300">
          Balances stay hidden until a wallet is connected. The built-in mock wallet starts with 1000 LYC and 250 OMEGA.
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-3">
        <Panel title="Transfer LYC">
          <Field label="Recipient" value={recipient} onChange={setRecipient} />
          <Field label="Amount" value={transferAmount} onChange={setTransferAmount} />
          <Action
            disabled={!connected || !onLycan || busy}
            onClick={() =>
              run(() => transferLyc(provider, wallet.account, recipient, transferAmount), 'Transfer confirmed.')
            }
          >
            Send LYC
          </Action>
        </Panel>

        <Panel title="Stake">
          <Field label="Stake amount" value={stakeAmount} onChange={setStakeAmount} />
          <Action disabled={!connected || !onLycan || busy} onClick={() => run(() => stakeLyc(provider, wallet.account, stakeAmount), 'Stake confirmed.')}>
            Stake LYC
          </Action>
          <Field label="Unstake amount" value={unstakeAmount} onChange={setUnstakeAmount} />
          <Action
            disabled={!connected || !onLycan || busy}
            onClick={() => run(() => requestUnstake(provider, wallet.account, unstakeAmount), 'Unstake requested.')}
          >
            Request unstake
          </Action>
          <Action
            disabled={!connected || !onLycan || busy || !snapshot.claimable}
            onClick={() => run(() => claimUnstake(provider, wallet.account), 'Unbonded LYC claimed.')}
          >
            Claim unbonded
          </Action>
          <p className="text-xs text-stone-400">
            Ready at epoch {snapshot.readyEpoch}. Current epoch {snapshot.currentEpoch}.
          </p>
        </Panel>

        <Panel title="Swap to OMEGA">
          <Field label="LYC amount" value={swapAmount} onChange={setSwapAmount} />
          <Field label="Slippage bps" value={slippage} onChange={setSlippage} />
          <p className="text-sm text-stone-300">Quote {quoteLabel} OMEGA</p>
          <p className="text-sm text-stone-300">Minimum received {minLabel} OMEGA</p>
          <Action
            disabled={!connected || !onLycan || busy}
            onClick={() =>
              run(async () => {
                const result = await swapLycForOmega(provider, wallet.account, swapAmount, Number(slippage))
                return result.hash
              }, 'Swap confirmed.')
            }
          >
            Swap
          </Action>
        </Panel>
      </section>

      {mock ? (
        <section className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <h2 className="text-sm font-medium text-white">Mock wallet controls</h2>
          <p className="mt-1 text-sm text-stone-400">
            These controls stand in for the wallet and chain while you review the desk.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="rounded-full border border-white/15 px-3 py-2 text-sm" onClick={() => mock.setChainId('0x1')}>
              Switch mock to Ethereum
            </button>
            <button className="rounded-full border border-white/15 px-3 py-2 text-sm" onClick={() => mock.setChainId('0x2d1')}>
              Switch mock to Lycan
            </button>
            <button
              className="rounded-full border border-white/15 px-3 py-2 text-sm"
              onClick={() => mock.setAccounts(['0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB'])}
            >
              Change mock account
            </button>
            <button
              className="rounded-full border border-white/15 px-3 py-2 text-sm"
              onClick={() => {
                mock.advanceEpoch()
                void refresh()
              }}
            >
              Advance epoch
            </button>
            <button className="rounded-full border border-white/15 px-3 py-2 text-sm" onClick={() => mock.forceNextRevert()}>
              Revert next transaction
            </button>
          </div>
        </section>
      ) : null}

      <footer className="rounded-2xl border border-white/10 p-4 text-sm text-stone-300">
        <p>{status}</p>
        {txHash ? (
          <p className="mt-2">
            Last transaction{' '}
            <a className="text-amber-300 underline" href={explorerTxUrl(txHash)} target="_blank" rel="noreferrer">
              {txHash}
            </a>
          </p>
        ) : null}
      </footer>
    </main>
  )
}

function Balance({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs uppercase tracking-wide text-stone-400">{label}</p>
      <p className="mt-2 break-all text-lg text-white">{value}</p>
    </article>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#1a1410] p-4">
      <h2 className="text-lg font-medium text-white">{title}</h2>
      {children}
    </section>
  )
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-stone-300">
      {label}
      <input
        className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-amber-400"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

function Action({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      className="rounded-full bg-amber-500 px-4 py-2 text-sm font-medium text-stone-950 disabled:cursor-not-allowed disabled:bg-stone-600 disabled:text-stone-300"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
