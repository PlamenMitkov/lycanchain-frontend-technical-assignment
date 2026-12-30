import { assertRecipient } from './address.ts'
import { formatTokenAmount, parseTokenAmount } from './amounts.ts'
import { isLycanChain } from './chain.ts'
import {
  LYC_DECIMALS,
  OMEGA_ADDRESS,
  OMEGA_DECIMALS,
  SELECTORS,
  STAKING_ADDRESS,
  SWAP_ADDRESS,
} from './constants.ts'
import { encodeCall, fromHex, padAddress, padUint, toHex } from './hex.ts'
import type { Eip1193Provider } from './provider.ts'
import { canClaimUnbonded } from './stake.ts'
import { minReceived, quoteOmegaOut } from './swap.ts'
import { confirmTransaction } from './tx.ts'

export type DeskSnapshot = {
  lyc: string
  omega: string
  staked: string
  unbonding: string
  readyEpoch: number
  currentEpoch: number
  claimable: boolean
}

async function requireAccount(provider: Eip1193Provider, account: string | null): Promise<string> {
  if (!account) {
    throw new Error('WalletDisconnected')
  }
  const chainId = (await provider.request({ method: 'eth_chainId' })) as string
  if (!isLycanChain(chainId)) {
    throw new Error('WrongNetwork')
  }
  return account
}

async function callUint(
  provider: Eip1193Provider,
  to: string,
  data: string,
): Promise<bigint> {
  const result = (await provider.request({
    method: 'eth_call',
    params: [{ to, data }, 'latest'],
  })) as string
  return fromHex(result)
}

export async function loadSnapshot(
  provider: Eip1193Provider,
  account: string,
): Promise<DeskSnapshot> {
  const lyc = fromHex((await provider.request({ method: 'eth_getBalance', params: [account, 'latest'] })) as string)
  const omega = await callUint(
    provider,
    OMEGA_ADDRESS,
    encodeCall(SELECTORS.balanceOf, [padAddress(account)]),
  )
  const staked = await callUint(
    provider,
    STAKING_ADDRESS,
    encodeCall(SELECTORS.stakedOf, [padAddress(account)]),
  )
  const unbonding = await callUint(
    provider,
    STAKING_ADDRESS,
    encodeCall(SELECTORS.unbondingOf, [padAddress(account)]),
  )
  const readyEpoch = Number(
    await callUint(provider, STAKING_ADDRESS, encodeCall(SELECTORS.readyEpochOf, [padAddress(account)])),
  )
  const currentEpoch = Number(
    await callUint(provider, STAKING_ADDRESS, encodeCall(SELECTORS.currentEpoch)),
  )

  return {
    lyc: formatTokenAmount(lyc, LYC_DECIMALS),
    omega: formatTokenAmount(omega, OMEGA_DECIMALS),
    staked: formatTokenAmount(staked, LYC_DECIMALS),
    unbonding: formatTokenAmount(unbonding, LYC_DECIMALS),
    readyEpoch,
    currentEpoch,
    claimable: canClaimUnbonded(unbonding, readyEpoch, currentEpoch),
  }
}

async function sendAndConfirm(
  provider: Eip1193Provider,
  tx: { from: string; to: string; value?: string; data?: string },
): Promise<string> {
  const chainId = (await provider.request({ method: 'eth_chainId' })) as string
  if (!isLycanChain(chainId)) {
    throw new Error('WrongNetwork')
  }
  const hash = (await provider.request({
    method: 'eth_sendTransaction',
    params: [tx],
  })) as string
  await confirmTransaction(provider, hash)
  return hash
}

export async function transferLyc(
  provider: Eip1193Provider,
  account: string | null,
  recipient: string,
  amount: string,
): Promise<string> {
  const from = await requireAccount(provider, account)
  const to = assertRecipient(recipient, from)
  const value = parseTokenAmount(amount, LYC_DECIMALS)
  const balance = fromHex(
    (await provider.request({ method: 'eth_getBalance', params: [from, 'latest'] })) as string,
  )
  if (value > balance) {
    throw new Error('InsufficientBalance')
  }
  return sendAndConfirm(provider, { from, to, value: toHex(value) })
}

export async function stakeLyc(
  provider: Eip1193Provider,
  account: string | null,
  amount: string,
): Promise<string> {
  const from = await requireAccount(provider, account)
  const value = parseTokenAmount(amount, LYC_DECIMALS)
  const balance = fromHex(
    (await provider.request({ method: 'eth_getBalance', params: [from, 'latest'] })) as string,
  )
  if (value > balance) {
    throw new Error('InsufficientBalance')
  }
  return sendAndConfirm(provider, {
    from,
    to: STAKING_ADDRESS,
    data: encodeCall(SELECTORS.stake, [padUint(value)]),
  })
}

export async function requestUnstake(
  provider: Eip1193Provider,
  account: string | null,
  amount: string,
): Promise<string> {
  const from = await requireAccount(provider, account)
  const value = parseTokenAmount(amount, LYC_DECIMALS)
  const staked = await callUint(
    provider,
    STAKING_ADDRESS,
    encodeCall(SELECTORS.stakedOf, [padAddress(from)]),
  )
  if (value > staked) {
    throw new Error('InsufficientStake')
  }
  return sendAndConfirm(provider, {
    from,
    to: STAKING_ADDRESS,
    data: encodeCall(SELECTORS.requestUnstake, [padUint(value)]),
  })
}

export async function claimUnstake(
  provider: Eip1193Provider,
  account: string | null,
): Promise<string> {
  const from = await requireAccount(provider, account)
  const unbonding = await callUint(
    provider,
    STAKING_ADDRESS,
    encodeCall(SELECTORS.unbondingOf, [padAddress(from)]),
  )
  const readyEpoch = Number(
    await callUint(provider, STAKING_ADDRESS, encodeCall(SELECTORS.readyEpochOf, [padAddress(from)])),
  )
  const currentEpoch = Number(
    await callUint(provider, STAKING_ADDRESS, encodeCall(SELECTORS.currentEpoch)),
  )
  if (unbonding === 0n) {
    throw new Error('NothingToClaim')
  }
  if (!canClaimUnbonded(unbonding, readyEpoch, currentEpoch)) {
    throw new Error('UnbondingNotReady')
  }
  return sendAndConfirm(provider, {
    from,
    to: STAKING_ADDRESS,
    data: encodeCall(SELECTORS.claimUnstake),
  })
}

export async function swapLycForOmega(
  provider: Eip1193Provider,
  account: string | null,
  amount: string,
  slippageBps: number,
): Promise<{ hash: string; quote: string; minOut: string }> {
  const from = await requireAccount(provider, account)
  const value = parseTokenAmount(amount, LYC_DECIMALS)
  const balance = fromHex(
    (await provider.request({ method: 'eth_getBalance', params: [from, 'latest'] })) as string,
  )
  if (value > balance) {
    throw new Error('InsufficientBalance')
  }
  const quote = quoteOmegaOut(value)
  const minOut = minReceived(quote, slippageBps)
  const hash = await sendAndConfirm(provider, {
    from,
    to: SWAP_ADDRESS,
    value: toHex(value),
    data: encodeCall(SELECTORS.swapExactLycForOmega, [padUint(minOut)]),
  })
  return {
    hash,
    quote: formatTokenAmount(quote, OMEGA_DECIMALS),
    minOut: formatTokenAmount(minOut, OMEGA_DECIMALS),
  }
}

export async function switchToLycan(provider: Eip1193Provider): Promise<void> {
  await provider.request({
    method: 'wallet_switchEthereumChain',
    params: [{ chainId: '0x2d1' }],
  })
}
