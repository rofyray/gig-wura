import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { suspendedPageAllowed } from "./lib/suspended-routes";
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
    : "http://127.0.0.1:56321";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""} https://js.paystack.co https://cdn.usesmileid.com https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase}`,
    "font-src 'self'",
    "worker-src 'self'",
    `connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")} https://*.usesmileid.com https://*.sentry.io https://challenges.cloudflare.com`,
    "frame-src https://checkout.paystack.com https://*.usesmileid.com https://challenges.cloudflare.com",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  let response = NextResponse.next({ request: { headers } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let admin = false;
  let authenticated = false;
  let suspended = false;
  if (url && key) {
    const client = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          for (const { name, value } of items) request.cookies.set(name, value);
          headers.set("cookie", request.cookies.toString());
          response = NextResponse.next({ request: { headers } });
          for (const { name, value, options } of items)
            response.cookies.set(name, value, options);
        },
      },
    });
    const { data, error } = await client.auth.getUser();
    authenticated = !error && !!data.user;
    admin = !error && data.user?.app_metadata.role === "admin";
    if (!error && data.user) {
      const { data: account } = await client
        .from("users")
        .select("status")
        .eq("id", data.user.id)
        .maybeSingle();
      suspended = account?.status === "suspended";
    }
  }
  if (suspended && !suspendedPageAllowed(request.nextUrl.pathname)) {
    const redirect = NextResponse.redirect(
      new URL("/account/suspended", request.url),
    );
    for (const cookie of response.cookies.getAll())
      redirect.cookies.set(cookie);
    response = redirect;
  } else if (
    (request.nextUrl.pathname === "/admin" ||
      request.nextUrl.pathname.startsWith("/admin/")) &&
    !admin
  ) {
    const redirect = NextResponse.redirect(
      new URL(authenticated ? "/" : "/sign-in?next=%2Fadmin", request.url),
    );
    for (const cookie of response.cookies.getAll())
      redirect.cookies.set(cookie);
    response = redirect;
  }
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.svg|icon-192.png|icon-512.png|sw.js|offline-fallback).*)",
  ],
};
