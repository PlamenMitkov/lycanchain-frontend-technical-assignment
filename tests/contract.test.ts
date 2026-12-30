import assert from 'node:assert/strict'
import { describe, it } from 'vitest'
import { assertRecipient } from '../src/lib/address.ts'
import { formatTokenAmount, parseTokenAmount } from '../src/lib/amounts.ts'
import { isLycanChain, normalizeChainId } from '../src/lib/chain.ts'
import {
  LYC_DECIMALS,
  MOCK_ACCOUNT,
  MOCK_ACCOUNT_ALT,
  OMEGA_DECIMALS,
} from '../src/lib/constants.ts'
import {
  claimUnstake,
  loadSnapshot,
  requestUnstake,
  stakeLyc,
  swapLycForOmega,
  transferLyc,
} from '../src/lib/desk.ts'
import { explorerTxUrl } from '../src/lib/explorer.ts'
import type { Eip1193Provider } from '../src/lib/provider.ts'
import { canClaimUnbonded } from '../src/lib/stake.ts'
import { minReceived, quoteOmegaOut } from '../src/lib/swap.ts'
import { confirmTransaction } from '../src/lib/tx.ts'
import { createWalletSession } from '../src/lib/wallet.ts'
import { createMockProvider } from '../src/mock/provider.ts'

const RECIPIENT = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359'
const BAD_CHECKSUM = '0xfb6916095ca1df60bB79Ce92cE3Ea74c37c5d359'

describe('Lycan Desk contract', () => {
  it('normalizes hex and decimal chain ids', () => {
    assert.equal(normalizeChainId('0x2d1'), 721)
    assert.equal(normalizeChainId('721'), 721)
    assert.equal(normalizeChainId(721), 721)
    assert.equal(normalizeChainId(' 0X02D1 '), 721)
    assert.throws(() => normalizeChainId('0x2d1oops'), /InvalidChain/)
    assert.throws(() => normalizeChainId('721.0'), /InvalidChain/)
  })

  it('accepts Lycan Mainnet and rejects another chain', () => {
    assert.equal(isLycanChain('0x2d1'), true)
    assert.equal(isLycanChain(721), true)
    assert.equal(isLycanChain('0x1'), false)
  })

  it('parses and formats LYC with 18 decimals', () => {
    assert.equal(parseTokenAmount('1.5', LYC_DECIMALS), 1500000000000000000n)
    assert.equal(formatTokenAmount(1500000000000000000n, LYC_DECIMALS), '1.5')
  })

  it('parses and formats OMEGA with 6 decimals', () => {
    assert.equal(parseTokenAmount('1.5', OMEGA_DECIMALS), 1500000n)
    assert.equal(formatTokenAmount(250000000n, OMEGA_DECIMALS), '250')
    assert.equal(parseTokenAmount('0.000001', OMEGA_DECIMALS), 1n)
    assert.equal(formatTokenAmount(1n, OMEGA_DECIMALS), '0.000001')
    assert.throws(() => parseTokenAmount('1.1234567', OMEGA_DECIMALS), /InvalidAmount/)
  })

  it('rejects a zero amount and too many fractional digits', () => {
    assert.throws(() => parseTokenAmount('0', LYC_DECIMALS), /InvalidAmount/)
    assert.throws(() => parseTokenAmount('', LYC_DECIMALS), /InvalidAmount/)
    assert.throws(() => parseTokenAmount('-1', LYC_DECIMALS), /InvalidAmount/)
    assert.throws(() => parseTokenAmount('0.000000000000000000', LYC_DECIMALS), /InvalidAmount/)
    assert.throws(() => parseTokenAmount('1.1234567890123456789', LYC_DECIMALS), /InvalidAmount/)
  })

  it('accepts a checksummed recipient and a lowercase recipient', () => {
    assert.equal(assertRecipient(RECIPIENT, MOCK_ACCOUNT), RECIPIENT)
    assert.equal(assertRecipient(RECIPIENT.toLowerCase(), MOCK_ACCOUNT), RECIPIENT.toLowerCase())
    assert.equal(
      assertRecipient(`0x${RECIPIENT.slice(2).toUpperCase()}`, MOCK_ACCOUNT),
      `0x${RECIPIENT.slice(2).toUpperCase()}`,
    )
  })

  it('rejects a mixed-case address with a bad checksum', () => {
    assert.throws(() => assertRecipient(BAD_CHECKSUM, MOCK_ACCOUNT), /InvalidAddress|BadChecksum/)
  })

  it('rejects the zero address and a transfer to the sender', () => {
    assert.throws(() => assertRecipient('0x0000000000000000000000000000000000000000', MOCK_ACCOUNT), /ZeroAddress/)
    assert.throws(() => assertRecipient(MOCK_ACCOUNT, MOCK_ACCOUNT), /SelfTransfer/)
  })

  it('quotes 2 OMEGA per LYC and applies slippage to the minimum received', () => {
    const quote = quoteOmegaOut(10n ** 18n)
    assert.equal(quote, 2000000n)
    assert.equal(minReceived(quote, 50), 1990000n)
    assert.equal(minReceived(quote, 500), 1900000n)
  })

  it('rejects slippage outside 1 to 500 basis points', () => {
    assert.throws(() => minReceived(2000000n, 0), /InvalidSlippage/)
    assert.throws(() => minReceived(2000000n, 501), /InvalidSlippage/)
  })

  it('treats a reverted receipt as a failed transaction', async () => {
    const provider = createMockProvider()
    provider.forceNextRevert()
    const hash = (await provider.request({
      method: 'eth_sendTransaction',
      params: [{ from: MOCK_ACCOUNT, to: RECIPIENT, value: '0x1' }],
    })) as string
    await assert.rejects(() => confirmTransaction(provider, hash), /TransactionReverted|Reverted/)
  })

  it('allows a claim only when unbonding is ready', () => {
    assert.equal(canClaimUnbonded(5n, 2, 1), false)
    assert.equal(canClaimUnbonded(5n, 2, 2), true)
    assert.equal(canClaimUnbonded(0n, 2, 2), false)
  })

  it('updates the session when the wallet changes account or chain', async () => {
    const provider = createMockProvider()
    const session = createWalletSession(provider)
    await session.connect()
    provider.setAccounts(['0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB'])
    provider.setChainId('0x1')
    assert.equal(session.getState().account?.toLowerCase(), '0xdbf03b407c01e7cd3cbea99509d93f8dddc8c6fb')
    assert.equal(session.getState().chainId, '0x1')
  })

  it('links a transaction to the Lycan explorer', () => {
    const hash = `0x${'ab'.repeat(32)}`
    assert.equal(explorerTxUrl(hash), `https://explorer.lycanchain.com/tx/${hash}`)
    assert.equal(explorerTxUrl(hash.toUpperCase().replace('0X', '0x')), `https://explorer.lycanchain.com/tx/${hash}`)
  })

  it('connects the mock wallet and loads the starting balances', async () => {
    const provider = createMockProvider()
    const session = createWalletSession(provider)
    const state = await session.connect()
    assert.equal(state.account, MOCK_ACCOUNT)
    const snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.lyc, '1000')
    assert.equal(snapshot.staked, '0')
  })

  it('refuses a transfer while the wallet is on another chain', async () => {
    const provider = createMockProvider()
    provider.setChainId('0x1')
    await assert.rejects(() => transferLyc(provider, MOCK_ACCOUNT, RECIPIENT, '1'), /WrongNetwork/)
    const snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.lyc, '1000')
  })

  it('does not claim unbonded LYC before the ready epoch', async () => {
    const provider = createMockProvider()
    await stakeLyc(provider, MOCK_ACCOUNT, '10')
    const { requestUnstake } = await import('../src/lib/desk.ts')
    await requestUnstake(provider, MOCK_ACCOUNT, '4')
    await assert.rejects(() => claimUnstake(provider, MOCK_ACCOUNT), /UnbondingNotReady|ClaimFailed/)
    const snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.unbonding, '4')
  })

  it('submits a swap with a minimum output below the quote', async () => {
    const provider = createMockProvider()
    const result = await swapLycForOmega(provider, MOCK_ACCOUNT, '1', 50)
    assert.equal(result.quote, '2')
    assert.equal(result.minOut, '1.99')
    const snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.lyc, '999')
    assert.equal(snapshot.omega, '252')
  })

  it('guards every desk operation against the wrong network', async () => {
    const provider = createMockProvider()
    provider.setChainId('0x1')
    const operations = [
      () => transferLyc(provider, MOCK_ACCOUNT, RECIPIENT, '1'),
      () => stakeLyc(provider, MOCK_ACCOUNT, '1'),
      () => requestUnstake(provider, MOCK_ACCOUNT, '1'),
      () => claimUnstake(provider, MOCK_ACCOUNT),
      () => swapLycForOmega(provider, MOCK_ACCOUNT, '1', 50),
    ]

    for (const operation of operations) {
      await assert.rejects(operation, /WrongNetwork/)
    }

    const snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.lyc, '1000')
    assert.equal(snapshot.staked, '0')
    assert.equal(snapshot.unbonding, '0')
  })

  it('excludes staked and unbonding LYC from the spendable balance', async () => {
    const provider = createMockProvider()
    await stakeLyc(provider, MOCK_ACCOUNT, '10')
    await requestUnstake(provider, MOCK_ACCOUNT, '4')

    let snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.lyc, '990')
    assert.equal(snapshot.staked, '6')
    assert.equal(snapshot.unbonding, '4')
    await assert.rejects(
      () => transferLyc(provider, MOCK_ACCOUNT, RECIPIENT, '991'),
      /InsufficientBalance/,
    )
    await assert.rejects(
      () => swapLycForOmega(provider, MOCK_ACCOUNT, '991', 50),
      /InsufficientBalance/,
    )

    provider.advanceEpoch()
    await assert.rejects(() => claimUnstake(provider, MOCK_ACCOUNT), /UnbondingNotReady/)
    provider.advanceEpoch()
    await claimUnstake(provider, MOCK_ACCOUNT)

    snapshot = await loadSnapshot(provider, MOCK_ACCOUNT)
    assert.equal(snapshot.lyc, '994')
    assert.equal(snapshot.staked, '6')
    assert.equal(snapshot.unbonding, '0')
  })

  it('uses integer floor math for quotes and minimum received', () => {
    assert.equal(quoteOmegaOut(10n ** 18n + 1n), 2000000n)
    assert.equal(minReceived(3n, 1), 2n)
    assert.throws(() => minReceived(2000000n, 1.5), /InvalidSlippage/)
  })

  it('polls until a transaction receipt is available', async () => {
    const hash = `0x${'cd'.repeat(32)}`
    let requests = 0
    const provider: Eip1193Provider = {
      async request({ method }) {
        assert.equal(method, 'eth_getTransactionReceipt')
        requests += 1
        return requests === 1 ? null : { transactionHash: hash, status: 1 }
      },
    }

    const receipt = await confirmTransaction(provider, hash, {
      pollIntervalMs: 0,
      timeoutMs: 100,
    })
    assert.equal(receipt.status, 1)
    assert.equal(requests, 2)
  })

  it('disconnects on an empty account event and ignores later provider events', async () => {
    const provider = createMockProvider()
    const session = createWalletSession(provider)
    await session.connect()

    provider.setAccounts([])
    assert.deepEqual(session.getState(), { account: null, chainId: null })

    provider.setAccounts([MOCK_ACCOUNT_ALT])
    provider.setChainId('0x2d1')
    assert.deepEqual(session.getState(), { account: null, chainId: null })
  })

  it('loads balances for a changed active account', async () => {
    const provider = createMockProvider()
    const session = createWalletSession(provider)
    await session.connect()
    provider.setAccounts([MOCK_ACCOUNT_ALT])

    const snapshot = await loadSnapshot(provider, session.getState().account!)
    assert.equal(snapshot.lyc, '40')
    assert.equal(snapshot.omega, '10')
  })
})
