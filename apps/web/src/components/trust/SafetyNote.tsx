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
    if (dismissible && sessionStorage.getItem(`safety:${variant}`))
      setHidden(true);
  }, [variant, dismissible]);
  if (hidden) return null;
  return (
    <aside className="gw-trust-note">
      <p>{t(`safety.notes.${variant}`)}</p>
      {dismissible && (
        <Button
          tone="ghost"
          onPress={() => {
            sessionStorage.setItem(`safety:${variant}`, "1");
            setHidden(true);
          }}
        >
          {t("safety.notes.dismiss")}
        </Button>
      )}
    </aside>
  );
}
