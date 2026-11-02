"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "@/ui/primitives";
import type { TrustActions } from "./types";
import "./trust.css";
export function BlockedUsers({
  users,
  actions,
}: {
  users: { id: string; name: string }[];
  actions: TrustActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section className="gw-trust-card">
      <h1>{t("trust.block.list")}</h1>
      {!users.length && <p>{t("trust.block.empty")}</p>}
      {users.map((user) => (
        <article key={user.id}>
          <p>{user.name}</p>
          <Button
            isDisabled={busy}
            tone="outline"
            onPress={() => {
              setBusy(true);
              void actions
                .unblockUserAction({ userId: user.id })
                .then((result) => {
                  if (result.ok) router.refresh();
                  else setError(result.errorKey);
                })
                .catch(() => setError("errors.generic"))
                .finally(() => setBusy(false));
            }}
          >
            {t("trust.block.unblock")}
          </Button>
        </article>
      ))}
      {error && <p role="alert">{t(error)}</p>}
    </section>
  );
}
