"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/ui/primitives";
import "./trust.css";
export function SafetyNote({
  variant,
}: {
  variant: "checkout" | "payout" | "message" | "offer" | "job";
}) {
  const t = useTranslations(),
    [hidden, setHidden] = useState(false),
    dismissible = !["checkout", "payout"].includes(variant);
  useEffect(() => {
    try {
      if (dismissible && sessionStorage.getItem(`safety:${variant}`))
        setHidden(true);
    } catch {
      /* Keep the safety note visible when storage is unavailable. */
    }
  }, [variant, dismissible]);
  if (hidden) return null;
  return (
    <aside className="gw-trust-note">
      <p>{t(`safety.notes.${variant}`)}</p>
      {dismissible && (
        <Button
          tone="ghost"
          onPress={() => {
            try {
              sessionStorage.setItem(`safety:${variant}`, "1");
            } catch {
              /* Dismiss for this mounted view. */
            }
            setHidden(true);
          }}
        >
          {t("safety.notes.dismiss")}
        </Button>
      )}
    </aside>
  );
}
