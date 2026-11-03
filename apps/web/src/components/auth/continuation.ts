export const AUTH_CONTINUATION_COOKIE = "gw-auth-next";
/** Preserve only known admin, checkout and concierge destinations across authentication. */
export function safeAuthContinuation(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 240) return null;
  if (input === "/admin") return input;
  const match =
    /^\/s\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\?tier=(basic|standard|premium))?$/.exec(
      input,
    );
  if (match?.[0] === input) return input;
  const concierge =
    /^\/concierge\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.exec(
      input,
    );
  return concierge?.[0] === input ? input : null;
}
