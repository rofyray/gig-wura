import { createClient } from "@supabase/supabase-js";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { localHttpUrl } from "./local-only";

export const demoPersonas = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    key: "adjoa",
    name: "Adjoa Boateng",
    mode: "client",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    key: "kojo",
    name: "Kojo Owusu",
    mode: "client",
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    key: "efua",
    name: "Efua Mensah",
    mode: "freelancer",
  },
  {
    id: "20000000-0000-4000-8000-000000000004",
    key: "yaw",
    name: "Yaw Asante",
    mode: "freelancer",
  },
  {
    id: "20000000-0000-4000-8000-000000000005",
    key: "akosua",
    name: "Akosua Danso",
    mode: "freelancer",
  },
  {
    id: "20000000-0000-4000-8000-000000000006",
    key: "ops",
    name: "GigWura Demo Ops",
    mode: "client",
  },
] as const;
export async function seedDemo() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Demo seed requires local Supabase");
  const admin = createClient(localHttpUrl(url, true).origin, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (resource, options) =>
        fetch(resource, { ...options, redirect: "error" }),
    },
  });
  const checked = async (operation: PromiseLike<{ error: unknown }>) => {
    if ((await operation).error) throw new Error("Demo fixture write failed");
  };
  for (const persona of demoPersonas) {
    const existing = await admin.auth.admin.getUserById(persona.id);
    if (
      existing.data.user &&
      existing.data.user.user_metadata.gigwura_demo !== true
    )
      throw new Error("Demo ID belongs to an unrelated user");
    if (!existing.data.user) {
      await checked(
        admin.auth.admin.createUser({
          id: persona.id,
          email: `${persona.key}@gigwura.example.test`,
          email_confirm: true,
          // Public test credential, accepted only for this loopback-only fixture.
          password: process.env.DEMO_PASSWORD ?? "GigWura-local-demo-2026!",
          user_metadata: { display_name: persona.name, gigwura_demo: true },
          app_metadata:
            persona.key === "ops"
              ? { role: "admin", admin_scopes: ["super"] }
              : {},
        }),
      );
    }
    await checked(
      admin
        .from("users")
        .update({
          display_name: persona.name,
          active_mode: persona.mode,
          is_client: persona.mode === "client",
          is_freelancer: persona.mode === "freelancer",
          onboarding: { [persona.mode]: "done" },
        })
        .eq("id", persona.id),
    );
    if (persona.mode === "client")
      await checked(
        admin.from("client_profiles").upsert({
          user_id: persona.id,
          name: persona.name,
          entity_type: persona.key === "kojo" ? "company" : "individual",
          business_name: persona.key === "kojo" ? "Kumasi Demo Trading" : null,
          region: persona.key === "kojo" ? "ashanti" : "greater-accra",
          city: persona.key === "kojo" ? "Kumasi" : "Accra",
        }),
      );
    else {
      const category =
        persona.key === "efua"
          ? "accounting-finance"
          : persona.key === "yaw"
            ? "digital-marketing"
            : "admin-va";
      const subcategory =
        persona.key === "efua"
          ? "bookkeeping"
          : persona.key === "yaw"
            ? "social-media"
            : "general-va";
      const title =
        persona.key === "efua"
          ? "Monthly bookkeeping for small shops"
          : persona.key === "yaw"
            ? "Social media support for your business"
            : "Inbox and order support for your shop";
      await checked(
        admin.from("freelancer_profiles").upsert({
          user_id: persona.id,
          handle: `${persona.key}-demo`,
          headline: title,
          bio: "Fictional local demo profile for GigWura development.",
          region: "greater-accra",
          city: "Accra",
          languages:
            persona.key === "akosua"
              ? [
                  { code: "en", level: "fluent" },
                  { code: "tw", level: "fluent" },
                  { code: "gaa", level: "fluent" },
                ]
              : [{ code: "en", level: "fluent" }],
          category_ids: [category],
          subcategory_ids: [subcategory],
          application_status: "approved",
          kyc_status: "verified",
          published: true,
          availability: { status: "available" },
        }),
      );
      const serviceId = persona.id.replace("20000000", "30000000");
      await checked(
        admin.from("services").upsert({
          id: serviceId,
          freelancer_id: persona.id,
          title,
          slug: `${persona.key}-demo-service`,
          category_id: category,
          subcategory_id: subcategory,
          description:
            "Fictional local demo service. Scope and delivery are agreed before work starts.",
          status: "published",
          billing: "monthly",
          gallery: [{ path: `${serviceId}/demo.png`, kind: "image" }],
          tiers: [
            {
              key: "basic",
              name: "Starter",
              summary: "A scoped starter package",
              price_pesewas: 150000,
              delivery_days: 7,
              revisions: 1,
              features: ["Agreed monthly work", "Progress update"],
            },
          ],
          min_price_pesewas: 150000,
        }),
      );
      await checked(
        admin.storage
          .from("service-media")
          .upload(
            `${serviceId}/demo.png`,
            Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5YQAAAAASUVORK5CYII=",
              "base64",
            ),
            { contentType: "image/png", upsert: true },
          ),
      );
    }
  }
  return { personas: demoPersonas.length, services: 3 };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  console.log(await seedDemo());
}
