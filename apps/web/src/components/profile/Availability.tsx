"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Select, Input, Textarea, Button } from "@/ui/primitives";

import { useAction } from "@/components/auth/useAction";
export function Availability({ initial }: { initial: unknown }) {
  const { setAvailability } = useActions().users;
  const t = useT();
  const value = initial as {
    status?: string;
    return_date?: string;
    message?: string;
  };
  const [status, setStatus] = useState(value.status ?? "available"),
    [returnDate, setDate] = useState(value.return_date ?? ""),
    [message, setMessage] = useState(value.message ?? ""),
    [saved, setSaved] = useState(false);
  const { error, pending, run } = useAction();
  return (
    <section className="gw-flow">
      <form
        className="gw-flow-card gw-flow-stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () =>
              setAvailability({
                status,
                ...(status === "away"
                  ? { ...(returnDate ? { returnDate } : {}), message }
                  : {}),
              }),
            () => setSaved(true),
          );
        }}
      >
        <h2>{t("profile.edit.availability.label")}</h2>
        <Select
          label={t("profile.edit.availability.label")}
          selectedKey={status}
          onSelectionChange={(v) => setStatus(String(v))}
          options={["available", "limited", "away"].map((id) => ({
            id,
            label: t(`profile.public.availability.${id}`, {
              date: returnDate || "…",
            }),
          }))}
        />
        {status === "away" && (
          <>
            <Input
              label={t("onboarding.extra.returnDate")}
              type="date"
              value={returnDate}
              onChange={setDate}
            />
            <Textarea
              label={t("profile.edit.availability.message")}
              value={message}
              onChange={setMessage}
              maxLength={300}
            />
          </>
        )}
        {error && <p role="alert">{t(error)}</p>}
        {saved && <p role="status">{t("profile.edit.saved")}</p>}
        <Button type="submit" isPending={pending}>
          {t("common.action.save")}
        </Button>
      </form>
    </section>
  );
}
