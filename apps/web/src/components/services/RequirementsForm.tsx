"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ServiceDraft } from "@gigwura/shared/schemas/marketplace";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";
import { AppShell } from "../AppShell";
import { Button, Field } from "../../ui/primitives";
import { createClient } from "../../lib/supabase/browser";
import { serviceLinks, type ActionResult } from "./types";
import "./services.css";
type Answer = { id: string; value: string; file?: AttachmentRef };
export function RequirementsForm({
  contractId,
  title,
  questions,
  dueAt,
  submit,
  sign,
}: {
  contractId: string;
  title: string;
  questions: ServiceDraft["requirements"];
  dueAt: string;
  submit: (input: {
    contractId: string;
    answers: Answer[];
  }) => Promise<ActionResult<unknown>>;
  sign: (input: {
    contractId: string;
    fileName: string;
    mime: string;
    size: number;
  }) => Promise<
    ActionResult<{ path: string; token: string; signedUrl: string }>
  >;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [answers, setAnswers] = useState<Answer[]>(
      questions.map((q) => ({ id: q.id, value: "" })),
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function update(id: string, value: Partial<Answer>) {
    setAnswers((current) =>
      current.map((a) => (a.id === id ? { ...a, ...value } : a)),
    );
  }
  async function upload(id: string, file: File) {
    setBusy(true);
    try {
      if (file.size > 10 * 1024 * 1024) {
        setError("errors.upload.tooLarge");
        return;
      }
      const result = await sign({
        contractId,
        fileName: file.name,
        mime: file.type,
        size: file.size,
      });
      if (!result.ok) {
        setError(result.errorKey);
        return;
      }
      const upload = await createClient()
        .storage.from("contract-files")
        .uploadToSignedUrl(result.data.path, result.data.token, file, {
          contentType: file.type,
        });
      if (upload.error) {
        setError("errors.upload.failed");
        return;
      }
      update(id, {
        file: {
          path: result.data.path,
          name: file.name,
          mime: file.type,
          size: file.size,
        },
      });
    } catch {
      setError("errors.upload.failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppShell
      title={title}
      active="contracts"
      links={serviceLinks}
      backHref={`/workroom/${contractId}`}
    >
      <form
        className="gw-service-stack gw-service-fields"
        onSubmit={(e) => {
          e.preventDefault();
          void (async () => {
            setBusy(true);
            setError("");
            try {
              const result = await submit({ contractId, answers });
              if (result.ok) {
                router.push(`/workroom/${contractId}`);
                router.refresh();
              } else setError(result.errorKey);
            } catch {
              setError("errors.generic");
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        <section className="gw-service-card gw-service-fields">
          <h2>{t("services.editor.requirements.title")}</h2>
          <p>{t("services.requirements.body")}</p>
          <p>
            {t("services.requirements.dueBy", {
              date: new Intl.DateTimeFormat("en-GH", {
                dateStyle: "medium",
                timeZone: "Africa/Accra",
              }).format(new Date(dueAt)),
            })}
          </p>
          {error && (
            <p role="alert" className="gw-error">
              {t(error, { maxMb: 10 })}
            </p>
          )}
          {questions.map((q) => (
            <Field
              key={q.id}
              id={`answer-${q.id}`}
              label={q.prompt}
              hint={t(
                q.required ? "common.label.required" : "common.label.optional",
              )}
            >
              {(props) =>
                q.type === "file" ? (
                  <>
                    <input
                      {...props}
                      type="file"
                      disabled={busy}
                      required={
                        q.required && !answers.find((a) => a.id === q.id)?.file
                      }
                      accept="image/jpeg,image/png,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,video/mp4"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void upload(q.id, file);
                      }}
                    />
                    {answers.find((a) => a.id === q.id)?.file && (
                      <p>{answers.find((a) => a.id === q.id)!.file!.name}</p>
                    )}
                  </>
                ) : q.type === "choice" ? (
                  <select
                    {...props}
                    required={q.required}
                    value={answers.find((a) => a.id === q.id)?.value ?? ""}
                    onChange={(e) => update(q.id, { value: e.target.value })}
                  >
                    <option value="">—</option>
                    {q.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : (
                  <textarea
                    {...props}
                    required={q.required}
                    maxLength={4000}
                    value={answers.find((a) => a.id === q.id)?.value ?? ""}
                    onChange={(e) => update(q.id, { value: e.target.value })}
                  />
                )
              }
            </Field>
          ))}
          <Button type="submit" isDisabled={busy}>
            {t("services.requirements.send")}
          </Button>
        </section>
      </form>
    </AppShell>
  );
}
