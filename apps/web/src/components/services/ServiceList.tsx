"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AppShell } from "../AppShell";
import { Button, Pill } from "../../ui/primitives";
import { serviceLinks, type ActionResult } from "./types";
import { formatGHS } from "@gigwura/shared/money";
import "./services.css";
type Row = {
  id: string;
  title: string;
  status: string;
  slug: string | null;
  minPricePesewas: number | null;
  moderation: {
    note?: string | undefined;
    reason_codes?: string[] | undefined;
  } | null;
  stats: {
    orders?: number | undefined;
    rating_avg?: number | undefined;
    rating_count?: number | undefined;
  };
};
export function ServiceList({
  rows,
  max,
  change,
}: {
  rows: Row[];
  max: number;
  change: (input: {
    serviceId: string;
    target: "paused" | "published" | "archived";
  }) => Promise<ActionResult<unknown>>;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState<string | null>(null);
  const atLimit =
    rows.filter((r) => ["published", "pending_review"].includes(r.status))
      .length >= max;
  async function act(id: string, target: "paused" | "published" | "archived") {
    setBusy(id);
    try {
      const result = await change({ serviceId: id, target });
      if (result.ok) router.refresh();
      else setError(result.errorKey);
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(null);
    }
  }
  return (
    <AppShell
      title={t("services.list.title")}
      mode="freelancer"
      active="account"
      links={serviceLinks}
      headerAction={
        <Button
          isDisabled={atLimit}
          onPress={() => router.push("/services/new")}
        >
          {t("services.list.create")}
        </Button>
      }
    >
      <div className="gw-service-stack">
        {atLimit && <p>{t("services.list.limit", { max })}</p>}
        {error && <p role="alert">{t(error)}</p>}
        {!rows.length && (
          <section className="gw-service-card">
            <h2>{t("services.list.empty.title")}</h2>
            <p>{t("services.list.empty.body")}</p>
          </section>
        )}
        {rows.map((row) => (
          <article className="gw-service-card" key={row.id}>
            <div className="gw-service-toolbar">
              <h2>{row.title}</h2>
              <Pill>{t(`status.service.${row.status}`)}</Pill>
            </div>
            {row.minPricePesewas !== null && (
              <p className="gw-service-price">
                {formatGHS(row.minPricePesewas)}
              </p>
            )}
            <p>
              {t("services.extra.orderCount", { count: row.stats.orders ?? 0 })}{" "}
              ·{" "}
              {row.stats.rating_avg
                ? t("common.label.rating", {
                    rating: row.stats.rating_avg,
                    count: row.stats.rating_count ?? 0,
                  })
                : t("common.label.noReviewsYet")}
            </p>
            {row.status === "changes_requested" && (
              <div className="gw-service-warning">
                <h3>{t("services.moderation.changes.title")}</h3>
                {row.moderation?.reason_codes?.map((reason) => (
                  <p key={reason}>
                    {t(`services.moderation.reason.${reason}`)}
                  </p>
                ))}
                {row.moderation?.note && <p>{row.moderation.note}</p>}
              </div>
            )}
            <div className="gw-service-actions">
              {!["archived", "pending_review", "paused"].includes(
                row.status,
              ) && (
                <a
                  className="gw-service-link"
                  href={`/services/${row.id}/edit`}
                >
                  {t("common.action.edit")}
                </a>
              )}
              {row.slug && row.status === "published" && (
                <a className="gw-service-link" href={`/s/${row.slug}`}>
                  {t("common.action.viewAll")}
                </a>
              )}
              {row.status === "published" && (
                <Button
                  tone="outline"
                  isDisabled={busy === row.id}
                  onPress={() => void act(row.id, "paused")}
                >
                  {t("services.actions.pause")}
                </Button>
              )}
              {row.status === "paused" && (
                <Button
                  tone="outline"
                  isDisabled={busy === row.id}
                  onPress={() => void act(row.id, "published")}
                >
                  {t("services.actions.resume")}
                </Button>
              )}
              {["published", "paused"].includes(row.status) && (
                <Button
                  tone="ghost"
                  isDisabled={busy === row.id}
                  onPress={() => void act(row.id, "archived")}
                >
                  {t("services.actions.archive")}
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
    </AppShell>
  );
}
