"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/ui/primitives";
import type {
  changeJobStatus as ChangeJobStatusAction,
  inviteFreelancer as InviteFreelancerAction,
} from "@/server/jobs/actions";
export function JobActions({
  jobId,
  changeJobStatus,
}: {
  jobId: string;
  changeJobStatus: typeof ChangeJobStatusAction;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function change(intent: "close" | "fill" | "cancel" | "keep") {
    setPending(true);
    const result = await changeJobStatus({ jobId, intent });
    setPending(false);
    if (result.ok) router.refresh();
    else setError(result.errorKey);
  }
  return (
    <div className="job-stack">
      <div className="job-actions">
        <Button isDisabled={pending} onPress={() => void change("keep")}>
          {t("jobs.detail.stillHiringYes")}
        </Button>
        <Button
          tone="outline"
          isDisabled={pending}
          onPress={() => void change("fill")}
        >
          {t("jobs.detail.markFilled")}
        </Button>
        <Button
          tone="ghost"
          isDisabled={pending}
          onPress={() => void change("close")}
        >
          {t("jobs.detail.close")}
        </Button>
        <Button
          tone="danger"
          isDisabled={pending}
          onPress={() => void change("cancel")}
        >
          {t("jobs.detail.cancel")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="job-error">
          {t(error)}
        </p>
      )}
    </div>
  );
}
export function InviteButton({
  jobId,
  freelancerId,
  inviteFreelancer,
}: {
  jobId: string;
  freelancerId: string;
  inviteFreelancer: typeof InviteFreelancerAction;
}) {
  const t = useTranslations(),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  return (
    <div>
      <Button
        isDisabled={pending}
        onPress={() => {
          void (async () => {
            setPending(true);
            const result = await inviteFreelancer({ jobId, freelancerId });
            setPending(false);
            setMessage(result.ok ? "jobs.detail.inviteSent" : result.errorKey);
          })();
        }}
      >
        {t("jobs.detail.invite")}
      </Button>
      {message && <p aria-live="polite">{t(message)}</p>}
    </div>
  );
}
