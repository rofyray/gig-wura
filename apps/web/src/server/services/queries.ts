import "server-only";
import { eq, and } from "drizzle-orm";
import { getDatabase, services } from "@gigwura/db";
import { getSessionUser } from "../auth/session";
import { redirect, notFound } from "next/navigation";
import { draftFromRow } from "@gigwura/server/services/validation";
import {
  serviceConfig,
  serviceTaxonomy,
  listMyServices,
} from "@gigwura/server/services/index";
export async function requireServiceEditor() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (user.status !== "active" || !user.isFreelancer) redirect("/onboarding");
  return user;
}
export async function editorData(id?: string, allowNew = false) {
  const user = await requireServiceEditor(),
    db = getDatabase();
  const [taxonomy, config] = await Promise.all([
    serviceTaxonomy(db),
    serviceConfig(db),
  ]);
  if (!id) return { user, taxonomy, config, row: null, draft: null };
  const [row] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, id), eq(services.freelancerId, user.id)));
  if (!row) {
    if (allowNew) return { user, taxonomy, config, row: null, draft: null };
    notFound();
  }
  if (!["draft", "changes_requested", "published"].includes(row.status))
    redirect("/services");
  return { user, taxonomy, config, row, draft: draftFromRow(row) };
}
export async function myServiceData() {
  const user = await requireServiceEditor();
  return {
    user,
    rows: await listMyServices(user.id),
    config: await serviceConfig(getDatabase()),
  };
}
