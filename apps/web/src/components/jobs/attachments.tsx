"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { JobDraft } from "@gigwura/shared/schemas/marketplace";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/ui/primitives";
export function JobAttachments({
  jobId,
  value,
  onChange,
}: {
  jobId: string | null;
  value: JobDraft["attachments"];
  onChange: (v: JobDraft["attachments"]) => void;
}) {
  const t = useTranslations(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function upload(file: File) {
    if (!jobId || value.length >= 5) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bucket: "job-attachments",
          parentId: jobId,
          size: file.size,
          mime: file.type,
        }),
      });
      const signed: unknown = await response.json();
      if (
        typeof signed !== "object" ||
        !signed ||
        !("ok" in signed) ||
        !signed.ok ||
        !("path" in signed) ||
        !("token" in signed) ||
        typeof signed.path !== "string" ||
        typeof signed.token !== "string"
      )
        throw new Error("upload");
      const result = await createClient()
        .storage.from("job-attachments")
        .uploadToSignedUrl(signed.path, signed.token, file, {
          contentType: file.type,
        });
      if (result.error) throw new Error("upload");
      onChange([
        ...value,
        {
          path: signed.path,
          name: file.name,
          size: file.size,
          mime: file.type,
        },
      ]);
    } catch {
      setError("errors.upload.failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="job-stack">
      <label className="job-label">
        {t("jobs.post.attachments")}
        <input
          className="job-control"
          type="file"
          accept=".pdf,.png,.jpg,.webp,.docx,.xlsx,.csv"
          disabled={!jobId || busy || value.length >= 5}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </label>
      {!jobId && <p className="job-muted">{t("common.action.saveDraft")}</p>}
      <ul className="job-attachments">
        {value.map((a) => (
          <li key={a.path}>
            {a.name}
            <Button
              tone="ghost"
              onPress={() => onChange(value.filter((x) => x.path !== a.path))}
            >
              {t("common.action.remove")}
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="job-error">
          {t(error)}
        </p>
      )}
    </div>
  );
}
