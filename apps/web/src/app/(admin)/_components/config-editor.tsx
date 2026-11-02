"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Input, Textarea } from "../../../ui/primitives";
import {
  platformConfigSchema,
  type PlatformConfigInput,
} from "@gigwura/shared/schemas/config";
export function ConfigEditor({
  config,
  version,
  history,
  editable,
  saveConfig,
  restoreConfig,
}: {
  config: PlatformConfigInput;
  version: number;
  history: { version: number; snapshot: unknown }[];
  editable: boolean;
  saveConfig: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
  restoreConfig: (
    input: unknown,
  ) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations("admin.configEditor");
  const errors = useTranslations();
  const router = useRouter();
  const [draft, setDraft] = useState(JSON.stringify(config, null, 2));
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<PlatformConfigInput | null>(null);
  const [restoreVersion, setRestoreVersion] = useState<number | undefined>(
    undefined,
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(restore = restoreVersion) {
    setBusy(true);
    try {
      const result = restore
        ? await restoreConfig({
            version: restore,
            expectedVersion: version,
            reason,
          })
        : await saveConfig({
            config: preview,
            expectedVersion: version,
            reason,
          });
      if (!result.ok) setMessage(errors(result.errorKey ?? "errors.generic"));
      else {
        setMessage(t("saved"));
        const saved = restore
          ? history.find((item) => item.version === restore)?.snapshot
          : preview;
        if (saved) setDraft(JSON.stringify(saved, null, 2));
        setPreview(null);
        setRestoreVersion(undefined);
        router.refresh();
      }
    } catch {
      setMessage(errors("errors.generic"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="admin-stack">
      <p>{t("warning")}</p>
      <p>
        {t("fees", {
          platform: config.platformFeeBps / 100,
          processing: config.processingFeeBps / 100,
          version,
        })}
      </p>
      <Textarea
        label={t("values")}
        value={draft}
        onChange={(v) => {
          setDraft(v);
          setPreview(null);
          setRestoreVersion(undefined);
        }}
        isReadOnly={!editable}
      />
      {editable && (
        <>
          <Input
            label={t("reason")}
            value={reason}
            onChange={setReason}
            minLength={10}
          />
          <Button
            onPress={() => {
              try {
                setPreview(platformConfigSchema.parse(JSON.parse(draft)));
                setMessage("");
              } catch {
                setMessage(errors("errors.validation"));
              }
            }}
          >
            {t("preview")}
          </Button>
          {preview && (
            <>
              <h2>{t("before")}</h2>
              <pre>{JSON.stringify(config, null, 2)}</pre>
              <h2>{t("after")}</h2>
              <pre>{JSON.stringify(preview, null, 2)}</pre>
              <Button
                isDisabled={busy || reason.trim().length < 10}
                onPress={() => {
                  void save();
                }}
              >
                {t("save")}
              </Button>
            </>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
      <h2>{t("history")}</h2>
      {history.map((h) => (
        <details key={h.version}>
          <summary>{t("version", { version: h.version })}</summary>
          <pre>{JSON.stringify(h.snapshot, null, 2)}</pre>
          {editable && (
            <Button
              isDisabled={busy || reason.trim().length < 10}
              onPress={() => {
                setRestoreVersion(h.version);
                setDraft(JSON.stringify(h.snapshot, null, 2));
                setPreview(platformConfigSchema.parse(h.snapshot));
              }}
            >
              {t("restore")}
            </Button>
          )}
        </details>
      ))}
    </div>
  );
}
