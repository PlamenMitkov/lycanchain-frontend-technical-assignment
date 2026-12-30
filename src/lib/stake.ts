export function canClaimUnbonded(
  unbonding: bigint,
  readyEpoch: number,
  currentEpoch: number,
): boolean {
  void readyEpoch
  void currentEpoch
  return unbonding > 0n
}
