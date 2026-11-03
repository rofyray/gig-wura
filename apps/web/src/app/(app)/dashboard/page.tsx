import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getVerifiedAuthContext, getSessionUser } from "@/server/auth/session";
import { withAuthContext } from "@gigwura/server/auth/context";
import {
  dashboardUser,
  dashboardNeedsYou,
  clientDashboard,
  freelancerDashboard,
  earningsSummary,
  currentEarningsPeriod,
  earningsPeriodSchema,
} from "@gigwura/server/dashboard/index";
import { AppShell } from "@/components/AppShell";
import { NotificationBell } from "@/components/notifications/notifications";
import { ContractActionsServer } from "@/components/contracts/action-server";
import {
  DashboardLoading,
  NeedsYou,
  ClientSections,
  ClientShortcuts,
  FreelancerSections,
  EarningsSection,
} from "@/components/dashboard/sections";
import "@/components/dashboard/dashboard.css";
export const metadata = { robots: { index: false, follow: false } };
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await getVerifiedAuthContext();
  if (!ctx) redirect("/sign-in?next=%2Fdashboard");
  const sessionUser = await getSessionUser();
  if (!sessionUser) redirect("/sign-in");
  if (sessionUser.status === "suspended") redirect("/account/suspended");
  if (
    !(sessionUser.activeMode === "client"
      ? sessionUser.isClient
      : sessionUser.isFreelancer)
  )
    redirect(ctx.appMetadata.role === "admin" ? "/admin" : "/onboarding");
  const user = await withAuthContext(ctx, () => dashboardUser(ctx.userId));
  if (user.status === "suspended") redirect("/account/suspended");
  // Start actionable work first; slower summaries are independent streamed sections.
  const needs = withAuthContext(ctx, () =>
    dashboardNeedsYou(user.id, user.activeMode),
  );
  const t = await getTranslations(),
    query = await searchParams,
    defaults = currentEarningsPeriod(),
    period = earningsPeriodSchema.safeParse({
      from: query.from ?? defaults.from,
      to: query.to ?? defaults.to,
    });
  return (
    <AppShell
      title={t("nav.dashboard")}
      subtitle={t(
        user.activeMode === "client" ? "nav.modeClient" : "nav.modeFreelancer",
      )}
      mode={user.activeMode}
      active="home"
      links={{
        home: "/dashboard",
        explore: "/search",
        jobs: "/jobs/find",
        messages: "/messages",
        contracts: "/workroom",
        wallet: "/wallet",
        account: "/settings",
      }}
      className="dashboard-shell"
      headerAction={
        <ContractActionsServer>
          <NotificationBell />
        </ContractActionsServer>
      }
    >
      <Suspense fallback={<DashboardLoading needs />}>
        <NeedsYou data={needs} />
      </Suspense>
      {user.activeMode === "client" ? (
        <>
          <Suspense fallback={<DashboardLoading />}>
            <ClientSections
              data={withAuthContext(ctx, () => clientDashboard(user.id))}
            />
          </Suspense>
          <ClientShortcuts />
        </>
      ) : (
        <>
          <Suspense fallback={<DashboardLoading />}>
            <FreelancerSections
              data={withAuthContext(ctx, () => freelancerDashboard(user.id))}
            />
          </Suspense>
          {period.success ? (
            <Suspense fallback={<DashboardLoading />}>
              <EarningsSection
                data={withAuthContext(ctx, () =>
                  earningsSummary(user.id, period.data),
                )}
              />
            </Suspense>
          ) : (
            <section className="dashboard-panel">
              <p role="alert">{t("dashboard.earnings.invalidPeriod")}</p>
              <Link href="/dashboard">{t("common.action.back")}</Link>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
