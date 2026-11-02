/** Suspension payout permission is server-owned and granted only after finance review. */
export function canReceivePayouts(
  user: { status: string; suspension: unknown } | null | undefined,
) {
  if (!user) return false;
  if (user.status === "active") return true;
  return (
    user.status === "suspended" &&
    typeof user.suspension === "object" &&
    user.suspension !== null &&
    "payouts_released" in user.suspension &&
    user.suspension.payouts_released === true
  );
}
