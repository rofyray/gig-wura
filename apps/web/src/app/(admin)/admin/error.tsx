"use client";
import { useTranslations } from "next-intl";
export default function AdminError({ reset }: { reset: () => void }) {
  const t = useTranslations();
  return (
    <section className="admin-stack">
      <p role="alert">{t("errors.generic")}</p>
      <button className="gw-button" onClick={reset}>
        {t("common.action.tryAgain")}
      </button>
    </section>
  );
}
