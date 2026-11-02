"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import { Input, Select, Checkbox, Button, Field } from "@/ui/primitives";

import { useAction } from "@/components/auth/useAction";
import { uploadProfileFile } from "./upload";
import type { OnboardingData } from "@/components/onboarding/load";
export function Credentials({
  items,
}: {
  items: OnboardingData["credentials"];
}) {
  const { submitCredential } = useActions().kyc;
  const t = useT(),
    router = useRouter();
  const [body, setBody] = useState("ICAG"),
    [memberNumber, setMemberNumber] = useState(""),
    [claimsPractisingLicence, setPractising] = useState(false),
    [file, setFile] = useState<File | null>(null);
  const { pending, error, run } = useAction();
  return (
    <section className="gw-flow-card gw-flow-stack">
      <h2>{t("credentials.title")}</h2>
      <p>{t("credentials.description")}</p>
      {items.map((item) => (
        <article key={item.id}>
          <h3>{t(`credentials.body.${item.body}`)}</h3>
          <p>
            {item.status === "verified"
              ? t("credentials.verified", {
                  date: item.expiresAt
                    ? new Date(item.expiresAt).toLocaleDateString("en-GH", {
                        timeZone: "Africa/Accra",
                      })
                    : t("common.label.verified"),
                })
              : item.status === "rejected"
                ? t("credentials.rejected", { note: item.note ?? "" })
                : item.status === "expired"
                  ? t("onboarding.extra.credentialExpired")
                  : t("credentials.submitted")}
          </p>
        </article>
      ))}
      <Select
        label={t("credentials.body.label")}
        selectedKey={body}
        onSelectionChange={(v) => {
          setBody(String(v));
          setPractising(false);
        }}
        options={["ICAG", "ACCA", "CIMA", "CITG", "CIMG"].map((id) => ({
          id,
          label: t(`credentials.body.${id}`),
        }))}
      />
      <Input
        label={t("credentials.memberNumber")}
        value={memberNumber}
        onChange={setMemberNumber}
      />
      {body === "ICAG" && (
        <Checkbox isSelected={claimsPractisingLicence} onChange={setPractising}>
          {t("credentials.practising")}
        </Checkbox>
      )}
      <Field
        id="credential-file"
        label={t("credentials.evidence")}
        hint={t("credentials.evidenceHint")}
      >
        {(props) => (
          <input
            {...props}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        )}
      </Field>
      {error && <p role="alert">{t(error)}</p>}
      <Button
        isPending={pending}
        isDisabled={!memberNumber}
        onPress={() =>
          run(
            async () => {
              const evidence = file
                ? await uploadProfileFile(file, "credentials")
                : null;
              return submitCredential({
                body,
                memberNumber,
                claimsPractisingLicence,
                ...(evidence ? { evidencePath: evidence.path } : {}),
              });
            },
            () => {
              setMemberNumber("");
              setFile(null);
              router.refresh();
            },
          )
        }
      >
        {t("common.action.submit")}
      </Button>
    </section>
  );
}
