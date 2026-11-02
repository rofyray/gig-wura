import { expect, it, vi } from "vitest";
import { parseAdminArgs, promoteStagingAdmin } from "./create-admin";
it("requires an explicit staging project and matching dedicated origin before sending credentials", async () => {
  const request = vi.fn<typeof fetch>();
  const ref = "abcdefghijklmnopqrst";
  expect(
    parseAdminArgs([
      "--email",
      "ops@example.test",
      "--scopes",
      "super",
      "--staging-project",
      ref,
    ]),
  ).toMatchObject({ stagingProject: ref });
  for (const url of [
    "https://different.supabase.co",
    `https://${ref}.supabase.co/path`,
    `https://${ref}.supabase.co?redirect=elsewhere`,
  ])
    await expect(
      promoteStagingAdmin(
        {
          url,
          serviceRoleKey: "test",
          email: "ops@example.test",
          scopes: ["super"],
          stagingProject: ref,
        },
        request,
      ),
    ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
