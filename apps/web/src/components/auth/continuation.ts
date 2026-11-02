export const AUTH_CONTINUATION_COOKIE = "gw-auth-next";
/** Only service detail URLs may survive authentication; never accept an origin or arbitrary path. */
export function safeServiceContinuation(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 240) return null;
  const match =
    /^\/s\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\?tier=(basic|standard|premium))?$/.exec(
      input,
    );
  return match ? input : null;
}
