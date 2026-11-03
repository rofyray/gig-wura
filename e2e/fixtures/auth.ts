import { randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { BrowserContext } from "@playwright/test";
import type { Database } from "../../packages/db/src/supabase.types";
import {
  localHttpUrl,
  localSupabaseConfig,
  LocalToolError,
} from "../../scripts/local-only";
import { personas, type Persona } from "./personas";
import { test as base, expect } from "./test";

export type TestActor = { id: string; email: string; persona: Persona };
type LocalConfig = ReturnType<typeof localSupabaseConfig>;

export function createFixtureDatabase(
  config: LocalConfig = localSupabaseConfig(),
) {
  const url = localHttpUrl(config.url, true).origin;
  return createClient<Database>(url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (resource, options) =>
        fetch(resource, { ...options, redirect: "error" }),
    },
  });
}

export function createActorFactory(
  context: BrowserContext,
  appUrl: string,
  config = localSupabaseConfig(),
) {
  const app = localHttpUrl(appUrl, true);
  const db = createFixtureDatabase(config);
  const created: { id: string; accessToken?: string }[] = [];

  async function asUser(persona: Persona): Promise<TestActor> {
    const identity = personas[persona];
    if (!identity) throw new LocalToolError("Unknown E2E persona");
    const suffix = randomUUID();
    const email = `e2e-${persona}-${suffix}@example.test`;
    const password = randomBytes(32).toString("base64url");
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: identity.name },
      app_metadata: {
        test_fixture: suffix,
        ...(identity.mode === "admin"
          ? { role: "admin", admin_scopes: [...identity.scopes] }
          : {}),
      },
    });
    if (error || !data.user)
      throw new LocalToolError("Could not create the disposable E2E account");
    const tracked: { id: string; accessToken?: string } = { id: data.user.id };
    created.push(tracked); // Register cleanup before any profile/session operation can fail.
    const id = data.user.id;
    const { error: modeError } = await db
      .from("users")
      .update({
        is_client: identity.mode === "client",
        is_freelancer: identity.mode === "freelancer",
        active_mode: identity.mode === "freelancer" ? "freelancer" : "client",
      })
      .eq("id", id);
    if (modeError)
      throw new LocalToolError("Could not prepare the disposable E2E identity");
    if (identity.mode === "client") {
      const { error: profileError } = await db.from("client_profiles").insert({
        user_id: id,
        name: identity.name,
        entity_type: identity.entity,
        region: identity.region,
      });
      if (profileError)
        throw new LocalToolError(
          "Could not prepare the disposable client profile",
        );
    } else if (identity.mode === "freelancer") {
      const { error: profileError } = await db
        .from("freelancer_profiles")
        .insert({
          user_id: id,
          handle: `e2e-${suffix.slice(0, 20)}`,
          category_ids: [identity.category],
          application_status: identity.approved ? "approved" : "draft",
          kyc_status: identity.approved ? "verified" : "none",
          published: identity.approved,
        });
      if (profileError)
        throw new LocalToolError(
          "Could not prepare the disposable freelancer profile",
        );
    }
    const jar = new Map<
      string,
      { name: string; value: string; options: CookieOptions }
    >();
    const auth = createServerClient<Database>(config.url, config.anonKey, {
      global: {
        fetch: (resource, options) =>
          fetch(resource, { ...options, redirect: "error" }),
      },
      cookies: {
        getAll: () =>
          [...jar.values()].map(({ name, value }) => ({ name, value })),
        setAll: (items) => {
          for (const cookie of items) jar.set(cookie.name, cookie);
        },
      },
    });
    const { data: session, error: signInError } =
      await auth.auth.signInWithPassword({ email, password });
    if (signInError || !session.session)
      throw new LocalToolError("Could not sign in the disposable E2E account");
    tracked.accessToken = session.session.access_token;
    await context.clearCookies({ name: /^sb-/ });
    await context.addCookies(
      [...jar.values()]
        .filter(({ value, options }) => value && options.maxAge !== 0)
        .map(({ name, value, options }) => ({
          name,
          value,
          domain: app.hostname,
          path: options.path ?? "/",
          httpOnly: options.httpOnly ?? false,
          secure: false,
          sameSite:
            options.sameSite === "strict" || options.sameSite === true
              ? ("Strict" as const)
              : options.sameSite === "none"
                ? ("None" as const)
                : ("Lax" as const),
          ...(options.maxAge
            ? { expires: Math.floor(Date.now() / 1000) + options.maxAge }
            : {}),
        })),
    );
    return { id, email, persona };
  }

  async function cleanup() {
    let failed = false;
    const failures: string[] = [];
    for (const user of created.splice(0).reverse()) {
      if (user.accessToken) {
        const { error } = await db.auth.admin.signOut(
          user.accessToken,
          "global",
        );
        if (error && error.status !== 401 && error.status !== 404) {
          failed = true;
          failures.push(
            `signOut:${error.status ?? "unknown"}:${error.code ?? "unknown"}`,
          );
        }
      }
      for (const table of ["client_profiles", "freelancer_profiles"] as const) {
        const { error } = await db.from(table).delete().eq("user_id", user.id);
        if (error) {
          failed = true;
          failures.push(`${table}:${error.code}`);
        }
      }
      const { error } = await db.auth.admin.deleteUser(user.id);
      if (error) {
        failed = true;
        failures.push(
          `deleteUser:${error.status ?? "unknown"}:${error.code ?? "unknown"}`,
        );
      }
    }
    await context.clearCookies({ name: /^sb-/ });
    if (failed)
      throw new LocalToolError(
        `Disposable E2E account cleanup failed: ${failures.join(", ")}`,
      );
  }
  return { asUser, cleanup };
}

export const test = base.extend<{
  db: SupabaseClient<Database>;
  asUser: (persona: Persona) => Promise<TestActor>;
}>({
  // Authenticated tests must not retain session cookies in trace/storage-state artifacts.
  trace: "off",
  screenshot: "off",
  video: "off",
  db: async ({ baseURL }, use) => {
    if (baseURL) localHttpUrl(baseURL, true);
    await use(createFixtureDatabase());
  },
  asUser: async ({ context, baseURL, trace, screenshot, video }, use) => {
    if (trace !== "off" || screenshot !== "off" || video !== "off")
      throw new LocalToolError(
        "Authenticated E2E suites must disable traces, screenshots and video before creating sessions",
      );
    if (!baseURL)
      throw new LocalToolError(
        "Authenticated E2E fixtures require a local baseURL",
      );
    const factory = createActorFactory(context, baseURL);
    try {
      await use(factory.asUser);
    } finally {
      await factory.cleanup();
    }
  },
});
export { expect };
