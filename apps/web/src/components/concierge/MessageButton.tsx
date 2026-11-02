"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
export function MessageButton({
  id,
  freelancerId,
  action,
  intent = "message",
}: {
  intent?: "message" | "offer";
  id: string;
  freelancerId: string;
  action: (input: {
    id: string;
    freelancerId: string;
    intent?: "message" | "offer";
  }) => Promise<{ ok: true; id: string } | { ok: false; errorKey: string }>;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div>
      <button
        className="gw-button"
        data-tone="primary"
        disabled={busy}
        onClick={() => {
          void (async () => {
            setBusy(true);
            try {
              const r = await action({ id, freelancerId, intent });
              if (r.ok) router.push(`/messages/${r.id}`);
              else setError(r.errorKey);
            } catch {
              setError("errors.generic");
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        {t(
          intent === "offer"
            ? "concierge.requestOffer"
            : "profile.public.message",
        )}
      </button>
      {error && <p role="alert">{t(error)}</p>}
    </div>
  );
}
