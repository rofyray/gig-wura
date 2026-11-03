"use client";
import type { TrustActions } from "../trust/types";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { formatGHS } from "@gigwura/shared/money";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";
import { Button } from "@/ui/primitives";
import { createClient } from "@/lib/supabase/browser";
import "../trust/trust.css";
export type DisputeView = {
  id: string;
  contractId: string;
  title: string;
  state: string;
  statement: string;
  targetDecisionAt: string;
  respondBy: string;
  amount: number;
  response: {
    statement?: string | undefined;
    evidence?: AttachmentRef[] | undefined;
    note?: string | undefined;
  } | null;
  evidence: {
    kind: string;
    userId: string;
    statement: string;
    files: AttachmentRef[];
  }[];
  decision: {
    rationale: string;
    to_freelancer_pesewas: number;
    to_client_pesewas: number;
  } | null;
  isOpener: boolean;
  userId: string;
};
export function DisputePanel({
  dispute: d,
  actions,
}: {
  dispute: DisputeView;
  actions: TrustActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<Record<string, File[]>>({}),
    [success, setSuccess] = useState(false);
  const active = ["awaiting_response", "under_review"].includes(d.state),
    canRespond = !d.isOpener && d.state === "awaiting_response";
  async function upload(selected: File[]) {
    const references: AttachmentRef[] = [];
    for (const file of selected) {
      const result = await actions.signEvidenceUploadAction({
        disputeId: d.id,
        fileName: file.name,
        mime: file.type,
        size: file.size,
      });
      if (!result.ok) {
        setError(result.errorKey);
        return null;
      }
      const uploaded = await createClient()
        .storage.from("dispute-evidence")
        .uploadToSignedUrl(result.data.path, result.data.token, file, {
          contentType: file.type,
        });
      if (uploaded.error) {
        setError("errors.upload.failed");
        return null;
      }
      references.push({
        path: result.data.path,
        name: file.name,
        mime: file.type,
        size: file.size,
      });
    }
    return references;
  }
  async function save(
    mode: "opening" | "response" | "extra",
    form: HTMLFormElement,
  ) {
    setBusy(true);
    setError("");
    try {
      const evidence = await upload(selected[mode] ?? []);
      const statement = formText(new FormData(form), "statement");
      if (!evidence) return;
      const result =
        mode === "opening"
          ? await actions.addOpeningEvidenceAction({
              disputeId: d.id,
              evidence,
            })
          : mode === "response"
            ? await actions.respondDisputeAction({
                disputeId: d.id,
                statement,
                evidence,
              })
            : await actions.addDisputeEvidenceAction({
                disputeId: d.id,
                statement,
                evidence,
              });
      if (!result.ok) setError(result.errorKey);
      else {
        setSuccess(true);
        setSelected((previous) => ({ ...previous, [mode]: [] }));
        form.reset();
        router.refresh();
      }
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  function files(items: AttachmentRef[]) {
    return (
      <ul className="gw-trust-files">
        {items.map((file) => (
          <li key={file.path}>
            <Button
              tone="ghost"
              onPress={() => {
                void (async () => {
                  const result = await actions.signEvidenceDownloadAction({
                    disputeId: d.id,
                    path: file.path,
                  });
                  if (result.ok) window.location.assign(result.data.url);
                  else setError(result.errorKey);
                })();
              }}
            >
              {file.name}
            </Button>
          </li>
        ))}
      </ul>
    );
  }
  function evidenceForm(mode: "opening" | "response" | "extra", max: number) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(mode, e.currentTarget);
        }}
      >
        {mode !== "opening" && (
          <label className="gw-trust-field">
            {t(
              mode === "response"
                ? "disputes.open.statement"
                : "trust.dispute.note",
            )}
            <textarea
              name="statement"
              required
              minLength={mode === "response" ? 50 : 10}
              maxLength={mode === "response" ? 3000 : 1000}
            />
          </label>
        )}
        <label className="gw-trust-field">
          {t("disputes.open.evidence")}
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf,.docx,.xlsx,.csv,video/mp4"
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              if (
                picked.length > max ||
                picked.some((f) => f.size > 10 * 1024 * 1024)
              ) {
                setError("errors.upload.tooLarge");
                e.target.value = "";
                setSelected((previous) => ({ ...previous, [mode]: [] }));
              } else {
                setSelected((previous) => ({ ...previous, [mode]: picked }));
                setError("");
              }
            }}
          />
        </label>
        <p>
          {t("trust.dispute.fileCount", { count: selected[mode]?.length ?? 0 })}
        </p>
        <Button
          type="submit"
          isDisabled={busy || (mode === "opening" && !selected[mode]?.length)}
        >
          {t(
            mode === "response"
              ? "disputes.respond.cta"
              : "trust.dispute.saveEvidence",
          )}
        </Button>
      </form>
    );
  }
  return (
    <main className="gw-trust-page gw-trust-stack">
      <a href={`/workroom/${d.contractId}`}>{d.title}</a>
      <section className="gw-trust-card">
        <h1>{t(`trust.dispute.${d.state}`)}</h1>
        <p>{formatGHS(d.amount)}</p>
        <p>
          {t("trust.dispute.expected", {
            date: new Intl.DateTimeFormat("en-GH", {
              dateStyle: "medium",
              timeZone: "Africa/Accra",
            }).format(new Date(d.targetDecisionAt)),
          })}
        </p>
        {active && (
          <p className="gw-trust-note">{t("trust.moneyStatus.held")}</p>
        )}
        <h2>{t("trust.dispute.opened")}</h2>
        <p>{d.statement}</p>
        {(d.response?.statement || d.response?.note) && (
          <>
            <h2>{t("trust.dispute.response")}</h2>
            <p>{d.response.statement ?? t("trust.dispute.noResponse")}</p>
            {files(d.response.evidence ?? [])}
          </>
        )}
        {d.evidence.map((note, i) => (
          <article className="gw-trust-review" key={i}>
            <p>{note.statement}</p>
            {files(note.files)}
          </article>
        ))}
      </section>
      {d.decision && (
        <section className="gw-trust-card">
          <h2>{t("disputes.decision.title", { title: d.title })}</h2>
          <p>
            {t("disputes.decision.split", {
              freelancerAmount: formatGHS(d.decision.to_freelancer_pesewas),
              clientAmount: formatGHS(d.decision.to_client_pesewas),
              freelancer: t("trust.party.freelancer"),
              client: t("trust.party.client"),
            })}
          </p>
          <h3>{t("disputes.decision.rationale")}</h3>
          <p>{d.decision.rationale}</p>
          <p>{t("disputes.decision.final")}</p>
        </section>
      )}
      {active &&
        d.isOpener &&
        !d.evidence.some((e) => e.kind === "opening") && (
          <section className="gw-trust-card">
            <h2>{t("trust.dispute.initialEvidence")}</h2>
            <p>{t("disputes.open.evidenceHint")}</p>
            {evidenceForm("opening", 10)}
          </section>
        )}
      {canRespond && (
        <section className="gw-trust-card">
          <h2>{t("trust.dispute.response")}</h2>
          <p>
            {t("disputes.respond.body", {
              date: new Intl.DateTimeFormat("en-GH", {
                dateStyle: "medium",
                timeZone: "Africa/Accra",
              }).format(new Date(d.respondBy)),
            })}
          </p>
          {evidenceForm("response", 10)}
        </section>
      )}
      {active &&
        !canRespond &&
        !d.evidence.some(
          (e) => e.userId === d.userId && e.kind === "extra",
        ) && (
          <section className="gw-trust-card">
            <h2>{t("trust.dispute.extra")}</h2>
            {evidenceForm("extra", 3)}
          </section>
        )}
      {error && (
        <p role="alert" className="gw-trust-error">
          {t(error)}
        </p>
      )}
      {success && <p role="status">{t("trust.dispute.saved")}</p>}
      <a href="/help">{t("trust.support")}</a>
    </main>
  );
}

function formText(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}
