import { afterAll, afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  freelancerProfiles,
  conciergeRequests,
  auditLogs,
  type Transaction,
} from "@gigwura/db";
import { rolledBack } from "../securepay/fixtures";
import { withAuthContext } from "../auth/context";
import {
  createConciergeRequest,
  claimConciergeRequest,
  getConciergeRequest,
  assignConcierge,
  addToShortlist,
  sendShortlist,
  markConciergeHired,
  closeConcierge,
} from "./index";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  new URL(url).port !== "56322" ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname)
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
afterEach(() => vi.unstubAllEnvs());
const auth = <T>(id: string, run: () => T, admin = false) =>
  withAuthContext(
    {
      userId: id,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: true,
      appMetadata: admin ? { role: "admin", admin_scopes: ["support"] } : {},
    },
    run,
  );
async function fixture(tx: Transaction) {
  const admin = randomUUID(),
    client = randomUUID(),
    other = randomUUID(),
    freelancer = randomUUID();
  for (const id of [admin, client, other, freelancer])
    await tx.execute(
      sql`insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(${id},${id + "@example.test"},now(),${JSON.stringify(id === admin ? { role: "admin", admin_scopes: ["support"] } : {})}::jsonb)`,
    );
  await tx
    .update(users)
    .set({ email: admin + "@example.test" })
    .where(eq(users.id, admin));
  await tx.insert(freelancerProfiles).values({
    userId: freelancer,
    handle: "conc" + freelancer.replaceAll("-", "").slice(0, 20),
    published: true,
    applicationStatus: "approved",
    kycStatus: "verified",
  });
  vi.stubEnv("OPS_EMAIL", admin + "@example.test");
  return { admin, client, other, freelancer };
}
it("guest intake, exact verified claim, private owner read, audited admin shortlist and state changes", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const input = {
      need: "Monthly bookkeeping for a small local business",
      name: "Client fixture",
      email: f.client + "@example.test",
      prefers: "email" as const,
      captchaToken: "fixture",
    };
    await tx.execute(sql`set local role service_role`);
    await expect(
      tx.transaction(async (nested) =>
        nested.execute(sql`select id from auth.users limit 1`),
      ),
    ).rejects.toBeDefined();
    const grants = await tx.execute<{ allowed: boolean }>(
      sql`select has_function_privilege('authenticated','private.concierge_ops_recipient(text)','execute') allowed`,
    );
    expect(grants[0]!.allowed).toBe(false);
    const captcha = vi.fn(async () => {});
    const r = await createConciergeRequest(
      input,
      { userId: null, ip: randomUUID() },
      tx,
      captcha,
    );
    expect(captcha).toHaveBeenCalledOnce();
    expect(r.reference).toMatch(/^GW-[A-F0-9]{12}$/);
    await expect(
      auth(f.other, () => claimConciergeRequest(r.id, f.other, tx)),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await auth(f.client, () => claimConciergeRequest(r.id, f.client, tx));
    await expect(
      auth(f.other, () => getConciergeRequest(r.id, f.other, tx)),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await auth(
      f.admin,
      () => assignConcierge(f.admin, r.id, f.admin, tx),
      true,
    );
    await auth(
      f.admin,
      () => addToShortlist(f.admin, r.id, f.freelancer, tx),
      true,
    );
    expect(
      (await auth(f.client, () => getConciergeRequest(r.id, f.client, tx)))
        .shortlist,
    ).toEqual([]);
    await tx.insert(freelancerProfiles).values({
      userId: f.other,
      handle: "conx" + f.other.replaceAll("-", "").slice(0, 20),
      published: true,
      applicationStatus: "approved",
      kycStatus: "verified",
    });
    await auth(f.admin, () => addToShortlist(f.admin, r.id, f.other, tx), true);
    await auth(f.admin, () => sendShortlist(f.admin, r.id, tx), true);
    expect(
      (await auth(f.client, () => getConciergeRequest(r.id, f.client, tx)))
        .shortlist,
    ).toHaveLength(2);
    await auth(f.admin, () => markConciergeHired(f.admin, r.id, tx), true);
    await auth(f.admin, () => closeConcierge(f.admin, r.id, tx), true);
    const audit = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, r.id));
    expect(audit).toHaveLength(6);
    expect(JSON.stringify(audit)).not.toContain(input.email);
  }));
it("daily rate limit cannot be bypassed with different IPs for the same normalized contact", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const input = {
      need: "Need a monthly assistant for order handling",
      name: "Guest fixture",
      email: f.client + "@example.test",
      prefers: "email" as const,
    };
    for (let i = 0; i < 3; i++)
      await createConciergeRequest(
        input,
        { userId: null, ip: randomUUID() },
        tx,
        async () => {},
      );
    await expect(
      createConciergeRequest(
        input,
        { userId: null, ip: randomUUID() },
        tx,
        async () => {},
      ),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
  }));
it("unpublished shortlist and unauthenticated admin mutations are denied", async () =>
  rolledBack(db, async (tx) => {
    const f = await fixture(tx);
    const [r] = await tx
      .insert(conciergeRequests)
      .values({ clientId: f.client, contact: {}, need: "Private request" })
      .returning();
    await expect(
      addToShortlist(f.admin, r!.id, f.freelancer, tx),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await tx
      .update(freelancerProfiles)
      .set({ published: false })
      .where(eq(freelancerProfiles.userId, f.freelancer));
    await expect(
      auth(
        f.admin,
        () => addToShortlist(f.admin, r!.id, f.freelancer, tx),
        true,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));
