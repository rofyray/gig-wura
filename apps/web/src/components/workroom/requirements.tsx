"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import type { ServiceDraft } from "@gigwura/shared/schemas/marketplace";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";

import { FileUpload } from "./files";
const draftSchema = z.array(
  z.object({
    id: z.string(),
    value: z.string(),
    file: attachmentSchema.optional(),
  }),
);
type Answer = { id: string; value: string; file?: AttachmentRef | undefined };
export function Requirements({
  contractId,
  userId,
  questions,
  dueAt,
}: {
  contractId: string;
  userId: string;
  questions: ServiceDraft["requirements"];
  dueAt: string;
}) {
  const { requirementsAction } = useContractActions();

  const t = useTranslations(),
    router = useRouter(),
    [answers, setAnswers] = useState<Answer[]>(
      questions.map((q) => ({ id: q.id, value: "" })),
    ),
    [loaded, setLoaded] = useState(false),
    [uploads, setUploads] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    key = `gigwura:requirements:${userId}:${contractId}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = draftSchema.safeParse(JSON.parse(raw));
        if (parsed.success)
          setAnswers(
            questions.map(
              (q) =>
                parsed.data.find((a) => a.id === q.id) ?? {
                  id: q.id,
                  value: "",
                },
            ),
          );
      }
    } catch {
      /* Storage can be disabled. */
    }
    setLoaded(true);
  }, [key, questions]);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem(key, JSON.stringify(answers));
      } catch {
        /* Submission remains available. */
      }
  }, [key, answers, loaded]);
  function update(id: string, value: Partial<Answer>) {
    setAnswers((current) =>
      current.map((a) => (a.id === id ? { ...a, ...value } : a)),
    );
  }
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const result = await requirementsAction({ contractId, answers });
      if (!result.ok) setError(result.errorKey);
      else {
        try {
          localStorage.removeItem(key);
        } catch {
          /* Submission has succeeded even when storage is disabled. */
        }
        router.replace(`/workroom/${contractId}?tab=milestones`);
        router.refresh();
      }
    } catch {
      setError("errors.network");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="workroom-panel"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2>{t("services.requirements.title")}</h2>
      <p>
        {new Intl.DateTimeFormat("en-GH", {
          dateStyle: "medium",
          timeZone: "Africa/Accra",
        }).format(new Date(dueAt))}
      </p>
      {questions.map((q) => {
        const answer = answers.find((a) => a.id === q.id);
        return (
          <div key={q.id}>
            <label>
              {q.prompt}
              {q.required ? " *" : ""}
              {q.type === "choice" ? (
                <select
                  required={q.required}
                  value={answer?.value ?? ""}
                  onChange={(e) => update(q.id, { value: e.target.value })}
                >
                  <option value="">{t("common.action.continue")}</option>
                  {q.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : q.type === "text" ? (
                <textarea
                  required={q.required}
                  maxLength={4000}
                  value={answer?.value ?? ""}
                  onChange={(e) => update(q.id, { value: e.target.value })}
                />
              ) : null}
            </label>
            {q.type === "file" && (
              <FileUpload
                contractId={contractId}
                maxFiles={1}
                onBusyChange={(busy) =>
                  setUploads((count) => count + (busy ? 1 : -1))
                }
                files={answer?.file ? [answer.file] : []}
                onChange={(files) => {
                  setAnswers((current) =>
                    current.map((a) =>
                      a.id === q.id
                        ? {
                            id: a.id,
                            value: "",
                            ...(files[0] ? { file: files[0] } : {}),
                          }
                        : a,
                    ),
                  );
                }}
              />
            )}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="workroom-error">
          {t(error)}
        </p>
      )}
      <button type="submit" disabled={busy || !loaded || uploads > 0}>
        {t("common.action.submit")}
      </button>
    </form>
  );
}
