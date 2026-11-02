import { createHmac, randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { test, expect } from "./fixtures/auth";

test("delegates camera access to Smile only on the verification route", async ({
  context,
  asUser,
}) => {
  await asUser("adjoa");
  const capture = await context.request.get("/onboarding/verify", {
    maxRedirects: 0,
  });
  expect(capture.headers()["permissions-policy"]).toBe(
    'camera=(self "https://cdn.usesmileid.com"), microphone=(), geolocation=()',
  );
  const home = await context.request.get("/");
  expect(home.headers()["permissions-policy"]).toBe(
    "camera=(self), microphone=(), geolocation=()",
  );
});

test("private exports require the active owner and can be downloaded only once", async ({
  context,
  asUser,
  db,
}) => {
  const actor = await asUser("adjoa");
  const ownCookies = await context.cookies();
  const id = randomUUID();
  const path = `${actor.id}/${id}.json`;
  const token = randomBytes(32).toString("hex");
  const hash = createHmac("sha256", process.env.HASH_PEPPER!)
    .update(token)
    .digest("hex");
  const url = process.env.DATABASE_URL!;
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("Local database required");
  const sql = postgres(url, { max: 1 });
  const payload = {
    version: 1,
    user: { id: actor.id, displayName: "Export test" },
  };
  try {
    const uploaded = await db.storage
      .from("data-exports")
      .upload(path, JSON.stringify(payload), {
        contentType: "application/json",
      });
    expect(uploaded.error).toBeNull();
    await sql`insert into data_rights_requests(id,user_id,kind,status,storage_path,token_hash,expires_at) values(${id},${actor.id},'export','ready',${path},${hash},now()+interval '1 day')`;
    const endpoint = `/api/data-export/${id}?token=${token}`;
    await context.clearCookies();
    expect((await context.request.get(endpoint)).status()).toBe(401);
    await asUser("kojo");
    expect((await context.request.get(endpoint)).status()).toBe(403);
    await context.clearCookies();
    await context.addCookies(ownCookies);
    const download = await context.request.get(endpoint);
    expect(download.status()).toBe(200);
    expect(download.headers()["cache-control"]).toContain("no-store");
    expect(download.headers()["content-disposition"]).toContain("attachment");
    expect(download.headers()["referrer-policy"]).toBe("no-referrer");
    expect(await download.json()).toEqual(payload);
    expect((await context.request.get(endpoint)).status()).toBe(403);
  } finally {
    await sql`delete from data_rights_requests where id=${id}`;
    await db.storage.from("data-exports").remove([path]);
    await sql.end();
  }
});

test("admin proxy ignores user-editable privilege claims and callback rejects redirect injection", async ({
  context,
  asUser,
  db,
  baseURL,
}) => {
  const actor = await asUser("adjoa");
  await db.auth.admin.updateUserById(actor.id, {
    user_metadata: { role: "admin", admin_scopes: ["super"] },
  });
  const denied = await context.request.get("/admin/users", { maxRedirects: 0 });
  expect(denied.status()).toBe(307);
  expect(new URL(denied.headers().location!, baseURL).pathname).toBe("/");
  const callback = await context.request.get(
    "/auth/callback?next=https://attacker.example",
    { maxRedirects: 0 },
  );
  expect(callback.status()).toBe(303);
  const destination = new URL(callback.headers().location!, baseURL);
  expect(destination.origin).toBe(new URL(process.env.APP_BASE_URL!).origin);
  expect(destination.pathname).toBe("/sign-in");
  expect(callback.headers()["cache-control"]).toContain("no-store");
});
