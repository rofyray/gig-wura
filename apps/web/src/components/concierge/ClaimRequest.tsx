"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
export function ClaimRequest({
  id,
  claim,
}: {
  id: string;
  claim: (
    id: string,
  ) => Promise<{ ok: true } | { ok: false; errorKey: string }>;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="dis-card">
      <p>{t("concierge.claim.body")}</p>
      <button
        className="gw-button"
        data-tone="primary"
        disabled={busy}
        onClick={() => {
          void (async () => {
            setBusy(true);
            try {
              const r = await claim(id);
              if (r.ok) router.refresh();
              else setError(r.errorKey);
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        {t("concierge.claim.action")}
      </button>
      {error && <p role="alert">{t(error)}</p>}
    </div>
  );
}
