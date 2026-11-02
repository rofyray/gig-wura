/** Page access only. Server actions and money services enforce their own fresh guards. */
export function suspendedPageAllowed(pathname: string) {
  return [
    "/account/suspended",
    "/wallet",
    "/guidelines",
    "/auth/callback",
  ].includes(pathname);
}
