import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPostAuthRedirect } from "@gigwura/server/users/index";
import { createClient } from "../../../lib/supabase/server";
import { syncVerifiedContact } from "../../../server/auth/session";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = process.env.APP_BASE_URL;
  if (!origin) return new Response(null, { status: 503 });
  const destination = new URL("/sign-in?error=callback", origin);
  const code = url.searchParams.get("code");
  if (code && code.length <= 2048) {
    try {
      const client = await createClient();
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        await syncVerifiedContact();
        destination.pathname =
          url.searchParams.get("next") === "reset"
            ? "/reset-password/confirm"
            : (await cookies()).has("gw-auth-next")
              ? "/onboarding/continue"
              : await getPostAuthRedirect(data.user.id);
        destination.search = "";
      }
    } catch {
      // Never put authorization codes, provider errors or session data in redirects/logs.
    }
  }
  const response = NextResponse.redirect(destination, 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
