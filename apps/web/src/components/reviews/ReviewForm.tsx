"use client";
import type { TrustActions } from "../trust/types";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/ui/primitives";
import "../trust/trust.css";
export function ReviewForm({
  contractId,
  direction,
  days,
  actions,
}: {
  contractId: string;
  direction: "client_to_freelancer" | "freelancer_to_client";
  days: number;
  actions: TrustActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const dims =
    direction === "client_to_freelancer"
      ? ["quality", "communication", "timeliness", "value"]
      : ["communication", "clarity", "paymentPromptness"];
  return (
    <section className="gw-trust-card">
      <h2>{t("trust.review.title")}</h2>
      <p>{t("reviews.sealed", { days })}</p>
      <form
        onSubmit={(e) => {
          void (async () => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const data = new FormData(e.currentTarget),
              ratings = Object.fromEntries(
                dims.map((d) => [d, Number(data.get(d))]),
              );
            try {
              const result = await actions.submitReviewAction({
                contractId,
                direction,
                ratings,
                text,
              });
              if (result.ok) router.refresh();
              else setError(result.errorKey);
            } catch {
              setError("errors.generic");
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        {dims.map((dim) => (
          <fieldset className="gw-trust-rating" key={dim}>
            <legend>
              {t(
                `reviews.dim.${dim === "paymentPromptness" ? "payment_promptness" : dim}`,
              )}
            </legend>
            {[1, 2, 3, 4, 5].map((score) => (
              <label key={score}>
                <input
                  type="radio"
                  name={dim}
                  value={score}
                  required
                  aria-label={t("trust.review.rating", { score })}
                />
                {score}
              </label>
            ))}
          </fieldset>
        ))}
        <label className="gw-trust-field">
          {t("reviews.text")}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            minLength={10}
            maxLength={1000}
            required
            aria-describedby="review-text-hint"
          />
        </label>
        <p id="review-text-hint" className="gw-trust-muted">
          {t("reviews.textHint")}{" "}
          {t("trust.review.count", { count: text.length })}
        </p>
        {error && (
          <p role="alert" className="gw-trust-error">
            {t(error)}
          </p>
        )}
        <Button type="submit" isDisabled={busy}>
          {t("reviews.submit")}
        </Button>
      </form>
    </section>
  );
}
