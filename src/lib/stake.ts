export function canClaimUnbonded(
  unbonding: bigint,
  readyEpoch: number,
  currentEpoch: number,
): boolean {
  return unbonding > 0n && currentEpoch >= readyEpoch
}
