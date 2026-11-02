"use client";
import type { TrustActions } from "../trust/types";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "@/ui/primitives";
import { ReportBlockControls } from "../trust/ReportBlockControls";
export type ReviewView = {
  id: string;
  text: string;
  overall: string;
  status?: string;
  reply: { text: string } | null;
  canReply?: boolean;
};
export function ReviewList({
  reviews,
  actions,
}: {
  reviews: ReviewView[];
  actions: TrustActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section className="gw-trust-card">
      <h2>{t("trust.review.published")}</h2>
      {!reviews.length && <p>{t("reviews.empty")}</p>}
      {reviews.map((review) => (
        <article className="gw-trust-review" key={review.id}>
          <p>{t("trust.review.rating", { score: review.overall })}</p>
          <p>{review.text}</p>
          {review.status === "sealed" && (
            <p className="gw-trust-muted">{t("trust.review.saved")}</p>
          )}
          {review.status === "hidden" && <p>{t("reviews.hidden")}</p>}
          {review.reply && <blockquote>{review.reply.text}</blockquote>}
          {review.canReply && !review.reply && (
            <details>
              <summary>{t("reviews.reply")}</summary>
              <form
                onSubmit={(e) => {
                  void (async () => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      const result = await actions.replyToReviewAction({
                        reviewId: review.id,
                        text: new FormData(e.currentTarget).get("text"),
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
                <label>
                  {t("reviews.replyHint")}
                  <textarea
                    name="text"
                    required
                    minLength={10}
                    maxLength={600}
                  />
                </label>
                <Button type="submit" isDisabled={busy}>
                  {t("reviews.reply")}
                </Button>
              </form>
            </details>
          )}
          {review.status !== "sealed" && review.status !== "hidden" && (
            <ReportBlockControls
              actions={actions}
              targetType="review"
              targetId={review.id}
            />
          )}
        </article>
      ))}
      {error && <p role="alert">{t(error)}</p>}
    </section>
  );
}
