import { describe, it, expect, vi } from "vitest";
import { parseAdminArgs, promoteLocalAdmin } from "./create-admin";
import { localHttpUrl, localSupabaseConfig } from "./local-only";

const account = {
  id: "f762d5bb-7b07-4ff9-9144-58a6950d81cb",
  email: "local@example.test",
  app_metadata: {
    provider: "email",
    providers: ["email"],
    retained: { marker: true },
    role: "user",
  },
  user_metadata: { display_name: "Local user", retained: true },
  aud: "authenticated",
  created_at: "2026-01-01T00:00:00Z",
};
const input = {
  url: "http://127.0.0.1:56321",
  serviceRoleKey: "local-test-credential",
  email: account.email,
  scopes: ["finance"] as const,
};

describe("local admin tooling", () => {
  it("normalizes email and scopes and rejects missing/unknown scope input", () => {
    expect(
      parseAdminArgs([
        "--email",
        " Local@Example.Test ",
        "--scopes",
        "finance,support,finance",
      ]),
    ).toEqual({ email: account.email, scopes: ["finance", "support"] });
    for (const args of [
      [],
      ["--email", account.email],
      ["--email", account.email, "--scopes", "root"],
      ["--email", account.email, "--scopes", "finance,"],
    ])
      expect(() => parseAdminArgs(args)).toThrow();
  });

  it.each([
    "https://project.supabase.co",
    "http://127.0.0.1.evil.test",
    "http://admin:secret@localhost:56321",
    "file:///tmp/db",
    "http://localhost:56321/path",
    "http://localhost:56321?redirect=elsewhere",
  ])("rejects %s before sending credentials", async (url) => {
    const request = vi.fn<typeof fetch>();
    await expect(
      promoteLocalAdmin({ ...input, url }, request),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it("updates only app_metadata and preserves unrelated metadata with fresh claims", async () => {
    const requests: {
      method: string;
      body: unknown;
      redirect: RequestRedirect | undefined;
    }[] = [];
    const request: typeof fetch = (resource, options) => {
      const url = new URL(
        resource instanceof Request ? resource.url : resource,
      );
      requests.push({
        method: options?.method ?? "GET",
        body:
          typeof options?.body === "string"
            ? (JSON.parse(options.body) as unknown)
            : null,
        redirect: options?.redirect,
      });
      if (url.pathname === "/auth/v1/admin/users")
        return Promise.resolve(Response.json({ users: [account] }));
      if (options?.method === "PUT")
        return Promise.resolve(
          Response.json({
            ...account,
            app_metadata: {
              ...account.app_metadata,
              role: "admin",
              admin_scopes: ["finance"],
            },
          }),
        );
      return Promise.resolve(Response.json(account));
    };
    expect(await promoteLocalAdmin(input, request)).toEqual({
      id: account.id,
      scopes: ["finance"],
    });
    expect(requests.filter(({ method }) => method === "PUT")).toEqual([
      {
        method: "PUT",
        redirect: "error",
        body: {
          app_metadata: {
            ...account.app_metadata,
            role: "admin",
            admin_scopes: ["finance"],
          },
        },
      },
    ]);
    expect(requests.every(({ redirect }) => redirect === "error")).toBe(true);
  });

  it("finds an existing account beyond the first admin API page", async () => {
    const pages: string[] = [];
    const request: typeof fetch = (resource, options) => {
      const url = new URL(
        resource instanceof Request ? resource.url : resource,
      );
      if (url.pathname === "/auth/v1/admin/users") {
        const page = url.searchParams.get("page") ?? "";
        pages.push(page);
        return Promise.resolve(
          Response.json({
            users:
              page === "1"
                ? Array.from({ length: 100 }, (_, index) => ({
                    ...account,
                    id: `other-${index}`,
                    email: `other-${index}@example.test`,
                  }))
                : [account],
          }),
        );
      }
      return Promise.resolve(
        Response.json(
          options?.method === "PUT"
            ? {
                ...account,
                app_metadata: { role: "admin", admin_scopes: ["finance"] },
              }
            : account,
        ),
      );
    };
    await promoteLocalAdmin(input, request);
    expect(pages).toEqual(["1", "2"]);
  });

  it("does not create or invite an unknown account", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ users: [] }));
    await expect(promoteLocalAdmin(input, request)).rejects.toThrow(
      "No local account",
    );
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("does not expose an upstream error body", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ msg: "secret-canary-never-log" }, { status: 403 }),
      );
    await expect(promoteLocalAdmin(input, request)).rejects.toThrow(
      "Could not list local accounts",
    );
  });

  it("accepts explicit loopback origins and fails with incomplete environment", () => {
    expect(localHttpUrl("http://[::1]:56321", true).hostname).toBe("[::1]");
    expect(() => localSupabaseConfig({})).toThrow("credentials are missing");
  });
});
