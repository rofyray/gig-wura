"use client";
import { useContractActions } from "@/components/contracts/action-context";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";

async function compress(file: File) {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.size < 500000
  )
    return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  return blob && blob.size < file.size
    ? new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
        type: "image/jpeg",
      })
    : file;
}
export function FileUpload({
  contractId,
  files,
  onChange,
  maxFiles = 10,
  onBusyChange,
}: {
  contractId: string;
  maxFiles?: number;
  onBusyChange?: (busy: boolean) => void;
  files: AttachmentRef[];
  onChange: (files: AttachmentRef[]) => void;
}) {
  const { signContractUpload } = useContractActions();

  const t = useTranslations(),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState("");
  async function upload(raw: File) {
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    setProgress(0);
    try {
      const file = await compress(raw);
      if (file.size > 10 * 1024 * 1024) {
        setError("errors.upload.tooLarge");
        return;
      }
      const result = await signContractUpload({
        contractId,
        fileName: file.name,
        mime: file.type,
        size: file.size,
      });
      if (!result.ok) {
        setError(result.errorKey);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("PUT", result.data.signedUrl);
        request.setRequestHeader("Content-Type", file.type);
        request.upload.onprogress = (event) => {
          if (event.lengthComputable)
            setProgress(Math.round((event.loaded / event.total) * 100));
        };
        request.onload = () =>
          request.status >= 200 && request.status < 300
            ? resolve()
            : reject(new Error("upload"));
        request.onerror = () => reject(new Error("upload"));
        request.send(file);
      });
      onChange([
        ...files,
        {
          path: result.data.path,
          name: file.name,
          mime: file.type,
          size: file.size,
        },
      ]);
    } catch {
      setError("errors.upload.failed");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <div>
      <label>
        {t("delivery.submit.files")}
        <input
          type="file"
          disabled={busy || files.length >= maxFiles}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />
      </label>
      {busy && (
        <progress
          aria-label={t("delivery.submit.files")}
          max={100}
          value={progress}
        />
      )}
      {files.map((file) => (
        <div className="workroom-row" key={file.path}>
          <span>{file.name}</span>
          <button
            type="button"
            onClick={() => onChange(files.filter((f) => f.path !== file.path))}
          >
            {t("common.action.remove")}
          </button>
        </div>
      ))}
      {error && (
        <p role="alert" className="workroom-error">
          {t(error)}
        </p>
      )}
    </div>
  );
}
export function Download({ file }: { file: AttachmentRef }) {
  const { signContractDownload } = useContractActions();

  const t = useTranslations(),
    [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          void (async () => {
            try {
              const result = await signContractDownload({ path: file.path });
              if (!result.ok) setError(result.errorKey);
              else
                window.open(
                  result.data.signedUrl,
                  "_blank",
                  "noopener,noreferrer",
                );
            } catch {
              setError("errors.network");
            }
          })();
        }}
      >
        {file.name}
      </button>
      {error && <p role="alert">{t(error)}</p>}
    </>
  );
}
