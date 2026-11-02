import { test, expect } from "./fixtures/auth";

test("upload signing binds owner paths and denies foreign contexts", async ({
  context,
  asUser,
  baseURL,
}) => {
  const actor = await asUser("adjoa");
  const origin = new URL(baseURL!).origin;
  const response = await context.request.post("/api/uploads/sign", {
    headers: { origin },
    data: { bucket: "portfolio", mime: "image/webp", size: 500 },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const signed = (await response.json()) as { ok: boolean; path: string };
  expect(signed.ok).toBe(true);
  expect(signed.path.startsWith(`${actor.id}/`)).toBe(true);
  const foreign = await context.request.post("/api/uploads/sign", {
    headers: { origin },
    data: {
      bucket: "contract-files",
      parentId: crypto.randomUUID(),
      mime: "application/pdf",
      size: 100,
    },
  });
  expect(foreign.status()).toBe(403);
  const csrf = await context.request.post("/api/uploads/sign", {
    headers: { origin: "https://other.example" },
    data: { bucket: "avatars", mime: "image/webp", size: 100 },
  });
  expect(csrf.status()).toBe(403);
  const oversized = await context.request.post("/api/uploads/sign", {
    headers: { origin },
    data: { bucket: "portfolio", mime: "image/webp", size: 3 * 1024 * 1024 },
  });
  expect(oversized.status()).toBe(400);
});
