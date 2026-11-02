import { test, expect } from "./fixtures/test";

for (const endpoint of ["sweeper", "reconcile"]) {
  test(`${endpoint} rejects a missing cron bearer`, async ({ request }) => {
    const response = await request.post(`/api/cron/${endpoint}`);
    expect(response.status()).toBe(401);
  });

  test(`${endpoint} rejects an incorrect cron bearer`, async ({ request }) => {
    const response = await request.post(`/api/cron/${endpoint}`, {
      headers: { Authorization: "Bearer invalid-e2e-secret" },
    });
    expect(response.status()).toBe(401);
  });

  test(`${endpoint} cannot be triggered with GET`, async ({ request }) => {
    const response = await request.get(`/api/cron/${endpoint}`);
    expect(response.status()).toBe(405);
  });
}
