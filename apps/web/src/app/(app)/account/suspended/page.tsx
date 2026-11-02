import { eq } from "drizzle-orm";
import { getDatabase, users, ledgerAccounts } from "@gigwura/db";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { formatGHS } from "@gigwura/shared/money";
import { getSessionUser } from "@/server/auth/session";
import "@/components/trust/trust.css";
export default async function Suspended() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (user.status !== "suspended") redirect("/dashboard");
  const db = getDatabase(),
    t = await getTranslations();
  const [row] = await db
      .select({ suspension: users.suspension })
      .from(users)
      .where(eq(users.id, user.id)),
    data = z
      .object({
        message: z.string(),
        appeal_contact: z.string(),
        support_whatsapp: z.string().nullable().optional(),
        payouts_released: z.boolean().optional(),
      })
      .parse(row!.suspension);
  const [balance] = await db
    .select({ amount: ledgerAccounts.balancePesewas })
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.id, `wallet:${user.id}:available`));
  return (
    <main className="gw-trust-page">
      <section className="gw-trust-card">
        <h1>{t("safety.suspended.title")}</h1>
        <p>{t("safety.suspended.body", { message: data.message })}</p>
        <p>
          {t("safety.suspended.appeal", { appealContact: data.appeal_contact })}
        </p>
        <a
          href={
            z.email().safeParse(data.appeal_contact).success
              ? `mailto:${data.appeal_contact}`
              : "/help"
          }
        >
          {t("trust.support")}
        </a>
        {data.support_whatsapp &&
          /^https:\/\/wa.me\/[0-9]+$/.test(data.support_whatsapp) && (
            <a href={data.support_whatsapp}>{t("trust.support")}</a>
          )}
        <p>{t("safety.suspended.funds")}</p>
        <p>{formatGHS(balance?.amount ?? 0)}</p>
        <a href="/wallet">{t("nav.wallet")}</a>
        <a href="/guidelines">{t("trust.guidelines.title")}</a>
      </section>
    </main>
  );
}
