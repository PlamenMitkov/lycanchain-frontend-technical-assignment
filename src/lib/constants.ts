export const LYCAN_CHAIN_ID = 721
export const LYCAN_CHAIN_ID_HEX = '0x2d1'
export const LYC_DECIMALS = 18
export const OMEGA_DECIMALS = 6
export const UNBONDING_EPOCHS = 2
export const EXPLORER_ORIGIN = 'https://explorer.lycanchain.com'

export const MOCK_ACCOUNT = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'
export const MOCK_ACCOUNT_ALT = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359'
export const STAKING_ADDRESS = '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB'
export const SWAP_ADDRESS = '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb'
export const OMEGA_ADDRESS = '0xE0f5206BBD039e7b0592d8918820024e2a7437b9'

export const SELECTORS = {
  stake: '0xa694fc3a',
  requestUnstake: '0x23095721',
  claimUnstake: '0x0a3ec230',
  stakedOf: '0xaf500ba3',
  unbondingOf: '0xacf09912',
  readyEpochOf: '0x98e086c1',
  currentEpoch: '0x76671808',
  swapExactLycForOmega: '0x10cd01ae',
  balanceOf: '0x70a08231',
} as const
