"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/ui/primitives";
import type { downloadAttachment as DownloadAttachmentAction } from "@/server/jobs/attachments";
export function AttachmentList({
  files,
  downloadAttachment,
}: {
  files: { name: string; path: string }[];
  downloadAttachment: typeof DownloadAttachmentAction;
}) {
  const t = useTranslations(),
    [error, setError] = useState("");
  async function download(path: string) {
    const result = await downloadAttachment({ path });
    if (result.ok) window.location.assign(result.data.url);
    else setError(result.errorKey);
  }
  if (!files.length) return null;
  return (
    <section>
      <h3>{t("jobs.post.attachments")}</h3>
      <ul className="job-attachments">
        {files.map((file) => (
          <li key={file.path}>
            <Button tone="outline" onPress={() => void download(file.path)}>
              {file.name}
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="job-error">
          {t(error)}
        </p>
      )}
    </section>
  );
}
