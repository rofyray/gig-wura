"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import { Input, Select, Button, Meter } from "@/ui/primitives";
import { entity_type, ghana_region } from "@gigwura/shared/enums";
import type { ClientProfileDraft } from "@gigwura/shared/schemas/profiles";

import { useAction } from "@/components/auth/useAction";
import type { OnboardingData } from "./load";
export function ClientWizard({ data }: { data: OnboardingData }) {
  const { saveClientProfile, completeClientOnboarding } = useActions().users;
  const t = useT(),
    router = useRouter();
  const p = data.client;
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ClientProfileDraft>({
    name: p?.name ?? data.user.displayName,
    businessName: p?.businessName ?? "",
    entityType: p?.entityType ?? null,
    industry: p?.industry ?? "",
    teamSize: p?.teamSize ?? "",
    region: p?.region ?? null,
    city: p?.city ?? "",
    links: Array.isArray(p?.links)
      ? p.links.filter((v): v is string => typeof v === "string")
      : [],
  });
  const { error, pending, run } = useAction();
  function field<K extends keyof ClientProfileDraft>(
    key: K,
    value: ClientProfileDraft[K],
  ) {
    setDraft({ ...draft, [key]: value });
  }
  return (
    <section className="gw-flow">
      <h1>{t("onboarding.client.title")}</h1>
      <p>{t("onboarding.client.subtitle")}</p>
      <Meter
        label={t("onboarding.freelancer.progress", {
          step: step + 1,
          total: 2,
        })}
        value={step ? 75 : 25}
      />
      <form
        className="gw-flow-card gw-flow-stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => saveClientProfile(draft),
            () => {
              if (!step) setStep(1);
              else
                run(completeClientOnboarding, () =>
                  router.push("/onboarding/continue"),
                );
            },
          );
        }}
      >
        {step === 0 ? (
          <>
            <Input
              label={t("onboarding.client.name")}
              value={draft.name}
              onChange={(v) => field("name", v)}
              isRequired
            />
            <Input
              label={t("onboarding.client.businessName")}
              value={draft.businessName ?? ""}
              onChange={(v) => field("businessName", v)}
            />
            <Select
              label={t("onboarding.client.entityType")}
              selectedKey={draft.entityType}
              onSelectionChange={(v) =>
                field("entityType", v as ClientProfileDraft["entityType"])
              }
              options={entity_type.map((id) => ({
                id,
                label: t(`onboarding.client.entity.${id}.label`),
              }))}
              isRequired
            />
            {draft.entityType && (
              <p>{t(`onboarding.client.entity.${draft.entityType}.hint`)}</p>
            )}
            {["company", "ngo", "government"].includes(
              draft.entityType ?? "",
            ) && <p>{t("onboarding.client.taxNote")}</p>}
            <Input
              label={t("onboarding.client.industry")}
              value={draft.industry ?? ""}
              onChange={(v) => field("industry", v)}
            />
            <Input
              label={t("onboarding.client.teamSize")}
              value={draft.teamSize ?? ""}
              onChange={(v) => field("teamSize", v)}
            />
          </>
        ) : (
          <>
            <Select
              label={t("onboarding.client.region")}
              selectedKey={draft.region}
              onSelectionChange={(v) =>
                field("region", v as ClientProfileDraft["region"])
              }
              options={ghana_region.map((id) => ({
                id,
                label: t(`common.region.${id}`),
              }))}
              isRequired
            />
            <Input
              label={t("onboarding.client.city")}
              value={draft.city ?? ""}
              onChange={(v) => field("city", v)}
            />
            <Input
              label={t("onboarding.client.links")}
              hint={t("onboarding.client.linksHint")}
              type="url"
              value={draft.links[0] ?? ""}
              onChange={(v) => field("links", v ? [v] : [])}
            />
          </>
        )}
        {error && (
          <p role="alert" className="gw-flow-error">
            {t(error)}
          </p>
        )}
        <div className="gw-flow-actions">
          {step > 0 && (
            <Button tone="outline" onPress={() => setStep(0)}>
              {t("common.action.back")}
            </Button>
          )}
          <Button type="submit" isPending={pending}>
            {t(step ? "common.action.done" : "common.action.continue")}
          </Button>
        </div>
      </form>
    </section>
  );
}
