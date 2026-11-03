"use client";
import { useTranslations } from "next-intl";
import "./reconcile-details.css";
import { knownKinds, type ReconcileMismatch } from "./reconcile-data";
export function ReconcileDetails({
  rows,
  total,
}: {
  rows: ReconcileMismatch[];
  total: number;
}) {
  const t = useTranslations("admin.reconcileDetails");
  if (!rows.length) return null;
  return (
    <section className="admin-stack">
      <h3>{t("title")}</h3>
      <ul>
        {rows.map((row, index) => (
          <li key={index}>
            <p>{t(knownKinds.has(row.kind) ? row.kind : "unknown")}</p>
            {row.reference && (
              <p className="admin-prose admin-reconcile-reference">
                {t("reference")}: <bdi>{row.reference}</bdi>
              </p>
            )}
            {row.id && (
              <p className="admin-prose admin-reconcile-reference">
                {t("record")}: <bdi>{row.id}</bdi>
              </p>
            )}
            {row.reference &&
              /^gw-(ms|po)-[A-Za-z0-9-]+$/.test(row.reference) && (
                <a
                  href={`/admin/contracts?query=${encodeURIComponent(row.reference)}`}
                >
                  {t("lookup")}
                </a>
              )}
          </li>
        ))}
      </ul>
      {total > rows.length && <p>{t("more", { count: rows.length })}</p>}
    </section>
  );
}
