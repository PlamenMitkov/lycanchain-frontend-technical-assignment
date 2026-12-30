# Technical assignment — Frontend Engineer (React.js / Web3)

**Company:** LycanChain  
**Contact:** contact@lycanchain.com  
**Time box:** 2 hours  
**Role focus:** React interfaces, wallet connectivity, EVM transactions, staking, and swaps

Please complete this assignment yourself. You may use Claude to navigate the repository. The fixes, any tests you add, and `NOTES.md` must be your own work, and you should be able to explain every change without the assistant.

## Context

LycanChain is an EVM-compatible network. Chain id `721` (`0x2d1`). Native token `LYC`, 18 decimals. The desk also shows `OMEGA`, a 6-decimal token used by the swap panel. Explorer transactions are published at `https://explorer.lycanchain.com`.

This repository is Lycan Desk, a small React dApp for wallet connection, LYC transfers, staking, and LYC to OMEGA swaps. By default the desk talks to a built-in mock wallet so the flows can be reviewed without a browser extension. Opening the app with `?wallet=injected` uses `window.ethereum` when that provider exists.

The app builds, and the mock wallet connects. It does not meet the contract below. Your job is to find the defects, fix them, and leave evidence of the fix.

## What to submit

1. The fixed source code.
2. `NOTES.md` with:
   - each defect you found
   - why it was wrong
   - how you fixed it
   - one production risk you would monitor after this desk ships
3. Any tests you added.

Keep the desk flows the same. Do not replace the app with a rewrite, and do not add a backend, a new wallet SDK, or a second UI library.

## How to run

This branch contains the brief. `main` has the same source and an empty `technical assignment.md`.

`package.json` lists the packages this app uses. `node_modules` is not included. Review `package.json` and `package-lock.json` before you install anything.

```bash
npm ci
npm test
npm run dev
```

The dev server listens on `http://127.0.0.1:4317`.

`npm test` runs the contract tests in `tests/contract.test.ts`. Those tests describe required behavior. A failing test is a defect. Passing the current tests is necessary and may not cover every issue in the spec, so read the contract as well as the test output.

## Desk contract

Amounts entered by the user are decimal strings. On-chain amounts are integers in the token's smallest unit. Do not use floating-point math for those amounts.

### Network

- Lycan Mainnet is chain id `721`. A wallet may report that id as `721`, `"721"`, or `"0x2d1"`.
- Normalize the reported chain id before comparing it.
- Transfer, stake, unstake, claim, and swap must refuse to send when the wallet is on any other chain. The error is `WrongNetwork`, and balances stay unchanged.
- The desk shows a wrong-network state and can request `wallet_switchEthereumChain` with chain id `0x2d1`.

### Wallet session

- Connect calls `eth_requestAccounts` and then reads `eth_chainId`.
- `accountsChanged` updates the active account. An empty account list disconnects the session.
- `chainChanged` updates the active chain id.
- Disconnect clears the account, the chain id, and the loaded balances.

### Amounts

- LYC uses 18 decimals. OMEGA uses 6 decimals.
- Parse the user string with the decimals of that token.
- Reject an empty string, a negative value, zero, and more fractional digits than the token allows.
- Format a raw amount with the same decimals. `250000000` OMEGA units display as `250`.

### Recipient

- The recipient is a `0x` address with 40 hexadecimal characters.
- An all-lowercase or all-uppercase address is accepted.
- A mixed-case address must match its EIP-55 checksum. A mixed-case address with the wrong checksum is `InvalidAddress`.
- The zero address is `ZeroAddress`.
- Sending LYC to the connected account is `SelfTransfer`.

### Transfer, stake, and swap submission

- The amount must be greater than zero and must not exceed the spendable balance.
- Stake locks LYC. Requesting an unstake moves stake into unbonding. Unbonding LYC is not spendable.
- Unbonding becomes claimable only when the current epoch is greater than or equal to the ready epoch. The ready epoch is the epoch at the unstake request plus `2`.
- A claim before the ready epoch is `UnbondingNotReady` and must not be reported as success. A claim with nothing unbonding is `NothingToClaim`.
- The swap quote is `2` OMEGA for `1` LYC, using integer math across the decimal gap.
- Slippage is an integer from `1` to `500` basis points. Any other value is `InvalidSlippage`.
- Minimum received is `quote * (10000 - slippageBps) / 10000`. A 50 bps limit on a quote of `2000000` is `1990000`.
- After `eth_sendTransaction` returns a hash, the desk waits for `eth_getTransactionReceipt`.
- The transaction succeeded only when the receipt status is `0x1` or `1`. Status `0x0` is `TransactionReverted`. A hash alone is not success.
- Balances refresh from the chain after a confirmed transaction.

### Explorer

- A confirmed transaction hash links to `https://explorer.lycanchain.com/tx/<hash>`.
- The hash is `0x` followed by 64 hexadecimal characters. The link uses the hash in lowercase.

## Mock wallet

The review controls can switch the mock wallet to Ethereum, change the account, advance the epoch, and revert the next transaction. Those controls are part of the local mock. They are not production wallet features.

## Out of scope

- Deploying contracts
- Indexing historical transfers
- WalletConnect or a second injected provider
- Fiat pricing
- Mobile app packaging

## Evaluation

We look at whether chain id, decimals, recipient checks, receipts, staking cooldown, slippage, wallet events, and explorer links match the contract, and whether your notes match the code you changed.
