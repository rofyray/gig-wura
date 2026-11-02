"use client";
import { useActions } from "@/components/auth/Actions";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import {
  Input,
  Textarea,
  Select,
  Button,
  Checkbox,
  Meter,
  Field,
} from "@/ui/primitives";
import { ghana_region, language_code } from "@gigwura/shared/enums";
import { categories } from "@gigwura/shared/categories";
import {
  freelancerProfileDraftSchema,
  type FreelancerProfileDraft,
} from "@gigwura/shared/schemas/profiles";
import { toPesewas } from "@gigwura/shared/money";
import { MoneyInput } from "@/ui/MoneyInput";

import { useAction } from "@/components/auth/useAction";
import { uploadProfileFile, mediaUrl } from "@/components/profile/upload";
import { PortfolioEditor } from "@/components/profile/PortfolioEditor";
import { Tags } from "@/components/profile/Tags";
import { Credentials } from "@/components/profile/Credentials";
import type { OnboardingData } from "./load";
const stepKeys = [
  "onboarding.freelancer.step.basics",
  "onboarding.freelancer.bio",
  "onboarding.freelancer.step.skills",
  "onboarding.freelancer.languages",
  "onboarding.freelancer.step.rates",
  "onboarding.freelancer.experience",
  "onboarding.freelancer.step.portfolio",
  "onboarding.freelancer.step.verify",
  "onboarding.freelancer.step.review",
];
function initial(data: OnboardingData): FreelancerProfileDraft {
  const p = data.freelancer!;
  return {
    handle: p.handle.startsWith("draft-") ? "" : p.handle,
    headline: p.headline ?? "",
    bio: p.bio ?? "",
    categoryIds: p.categoryIds as FreelancerProfileDraft["categoryIds"],
    subcategoryIds: p.subcategoryIds ?? [],
    skills: p.skills ?? [],
    tools: p.tools ?? [],
    languages: freelancerProfileDraftSchema.shape.languages.parse(p.languages),
    ...(p.region ? { region: p.region } : {}),
    city: p.city ?? "",
    ...(p.hourlyGuidePesewas !== null
      ? { hourlyGuidePesewas: p.hourlyGuidePesewas }
      : {}),
    ...(p.projectFromPesewas !== null
      ? { projectFromPesewas: p.projectFromPesewas }
      : {}),
    ...(p.monthlyFromPesewas !== null
      ? { monthlyFromPesewas: p.monthlyFromPesewas }
      : {}),
    availability: { status: "available" },
    experience: freelancerProfileDraftSchema.shape.experience.parse(
      p.experience ?? [],
    ),
    education: freelancerProfileDraftSchema.shape.education.parse(
      p.education ?? [],
    ),
    certifications: freelancerProfileDraftSchema.shape.certifications.parse(
      p.certifications ?? [],
    ),
  };
}
export function FreelancerWizard({
  data,
  editing = false,
}: {
  data: OnboardingData;
  editing?: boolean;
}) {
  const { saveFreelancerProfile, reserveHandle, submitApplication } =
    useActions().users;
  const {
    saveIdentity,
    checkHandleAvailability,
    getApplicationReadiness,
    checkProfileText,
  } = useActions().onboarding;
  const t = useT(),
    router = useRouter();
  const [step, setStep] = useState(0),
    [draft, setDraft] = useState(() => initial(data)),
    [name, setName] = useState(data.user.displayName),
    [avatar, setAvatar] = useState(data.user.avatarPath),
    [available, setAvailable] = useState<boolean | null>(null),
    [saved, setSaved] = useState(false);
  const [contactWarning, setContactWarning] = useState(false);
  const latestDraft = useRef(draft);
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  const [readiness, setReadiness] = useState<{
    complete: boolean;
    percent: number;
    missing: string[];
  } | null>(null);
  const { pending, error, run } = useAction();
  const locked = !["draft", "changes_requested"].includes(
    data.freelancer!.applicationStatus,
  );
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (draft.handle.length < 3 || locked) return;
      void checkHandleAvailability(draft.handle).then((result) => {
        if (active && result.ok) setAvailable(result.data.available);
      });
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [draft.handle, locked]);
  useEffect(() => {
    let active = true;
    void getApplicationReadiness().then((result) => {
      if (active && result.ok) setReadiness(result.data);
    });
    return () => {
      active = false;
    };
  }, [step, data.portfolio.length, data.user.avatarPath]);
  useEffect(() => {
    if (step !== 1) return;
    let active = true;
    const timer = setTimeout(() => {
      void checkProfileText({ headline: draft.headline, bio: draft.bio }).then(
        (result) => {
          if (active && result.ok)
            setContactWarning(result.data.hasContactInfo);
        },
      );
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [step, draft.headline, draft.bio, checkProfileText]);
  function field<K extends keyof FreelancerProfileDraft>(
    key: K,
    value: FreelancerProfileDraft[K],
  ) {
    latestDraft.current = { ...latestDraft.current, [key]: value };
    setDraft(latestDraft.current);
    setSaved(false);
  }
  async function saveStep() {
    const current = latestDraft.current;
    if (step === 0) {
      const identity = await saveIdentity({
        displayName: name,
        ...(avatar ? { avatarPath: avatar } : {}),
      });
      if (!identity.ok) return identity;
      if (!locked) {
        const handle = await reserveHandle(current.handle);
        if (!handle.ok) return handle;
      }
      return { ok: true as const, data: {} };
    }
    const patch =
      step === 1
        ? { headline: current.headline, bio: current.bio }
        : step === 2
          ? {
              categoryIds: current.categoryIds,
              subcategoryIds: current.subcategoryIds,
              skills: current.skills,
              tools: current.tools,
            }
          : step === 3
            ? {
                languages: current.languages,
                ...(current.region ? { region: current.region } : {}),
                city: current.city,
              }
            : step === 4
              ? {
                  ...(current.hourlyGuidePesewas !== undefined
                    ? { hourlyGuidePesewas: current.hourlyGuidePesewas }
                    : {}),
                  ...(current.projectFromPesewas !== undefined
                    ? { projectFromPesewas: current.projectFromPesewas }
                    : {}),
                  ...(current.monthlyFromPesewas !== undefined
                    ? { monthlyFromPesewas: current.monthlyFromPesewas }
                    : {}),
                }
              : step === 5
                ? {
                    experience: current.experience,
                    education: current.education,
                    certifications: current.certifications,
                  }
                : {};
    if (!Object.keys(patch).length) return { ok: true as const, data: {} };
    return saveFreelancerProfile(patch);
  }
  function navigate(next: number) {
    run(saveStep, () => {
      setStep(next);
      setSaved(true);
      router.refresh();
    });
  }
  const missingLabels: Record<string, string> = {
    photo: "onboarding.freelancer.photo",
    handle: "onboarding.freelancer.handle",
    headline: "onboarding.freelancer.headline",
    bio: "onboarding.freelancer.bio",
    category: "onboarding.freelancer.categories",
    skills: "onboarding.freelancer.skills",
    language: "onboarding.freelancer.languages",
    portfolio: "profile.public.portfolio",
    contact: "application.reason.contact_details_in_profile",
    kyc: "kyc.why.title",
  };
  return (
    <section className="gw-flow">
      <h1>
        {t(editing ? "profile.edit.title" : "onboarding.freelancer.title")}
      </h1>
      {!editing && <p>{t("onboarding.freelancer.subtitle", { hours: 48 })}</p>}
      <Meter
        label={t("onboarding.freelancer.progress", {
          step: step + 1,
          total: 9,
        })}
        value={readiness?.percent ?? 0}
      />
      <nav aria-label={t("onboarding.freelancer.title")}>
        <ol className="gw-flow-nav gw-flow-steps">
          {stepKeys.map((key, index) => (
            <li key={index}>
              <Button
                tone={index === step ? "primary" : "outline"}
                {...(index === step ? { "aria-current": "step" as const } : {})}
                isDisabled={pending}
                onPress={() => navigate(index)}
              >
                {index + 1}. {t(key)}
              </Button>
            </li>
          ))}
        </ol>
      </nav>
      <form
        className="gw-flow-card gw-flow-stack"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(editing ? step : Math.min(step + 1, 8));
        }}
      >
        <fieldset disabled={pending} className="gw-flow-stack">
          <h2>{t(stepKeys[step]!)}</h2>
          {step === 0 && (
            <>
              <Input
                label={t("auth.signUp.nameLabel")}
                value={name}
                onChange={setName}
                isRequired
                maxLength={120}
              />
              {avatar && (
                <img
                  className="gw-flow-image"
                  src={mediaUrl("avatars", avatar)}
                  alt={name}
                  width={96}
                  height={96}
                />
              )}
              <Field
                id="avatar-upload"
                label={t("onboarding.freelancer.photo")}
                hint={t("onboarding.freelancer.photoHint")}
              >
                {(props) => (
                  <input
                    {...props}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={pending}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file)
                        run(
                          async () => {
                            const media = await uploadProfileFile(
                              file,
                              "avatars",
                            );
                            const result = await saveIdentity({
                              displayName: name,
                              avatarPath: media.path,
                            });
                            if (result.ok) setAvatar(media.path);
                            return result;
                          },
                          () => router.refresh(),
                        );
                    }}
                  />
                )}
              </Field>
              <Input
                label={t("onboarding.freelancer.handle")}
                hint={t("onboarding.freelancer.handleHint", {
                  handle: draft.handle,
                })}
                value={draft.handle}
                onChange={(v) => {
                  field("handle", v.toLowerCase());
                  setAvailable(null);
                }}
                isDisabled={locked}
                minLength={3}
                maxLength={30}
                pattern="[a-z0-9-]{3,30}"
                isRequired
              />
              {available !== null && !locked && (
                <p role="status">
                  {t(
                    available
                      ? "onboarding.extra.handleAvailable"
                      : "onboarding.freelancer.handleTaken",
                  )}
                </p>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <Input
                label={t("onboarding.freelancer.headline")}
                hint={t("onboarding.freelancer.headlineHint")}
                value={draft.headline}
                onChange={(v) => field("headline", v)}
                maxLength={70}
                isRequired
              />
              <output>{draft.headline.length}/70</output>
              <Textarea
                label={t("onboarding.freelancer.bio")}
                hint={t("onboarding.freelancer.bioHint")}
                value={draft.bio}
                onChange={(v) => field("bio", v)}
                maxLength={1200}
                minLength={80}
                isRequired
              />
              <output>{draft.bio.length}/1200</output>
              {contactWarning && (
                <p role="alert">
                  {t("application.reason.contact_details_in_profile")}
                </p>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <fieldset className="gw-flow-stack">
                <legend>{t("onboarding.freelancer.categories")}</legend>
                {Object.entries(categories).map(([id, category]) => (
                  <Checkbox
                    key={id}
                    isSelected={draft.categoryIds.includes(
                      id as keyof typeof categories,
                    )}
                    onChange={(selected) =>
                      field(
                        "categoryIds",
                        selected
                          ? [
                              ...draft.categoryIds,
                              id as keyof typeof categories,
                            ]
                          : draft.categoryIds.filter((v) => v !== id),
                      )
                    }
                  >
                    {t(category.nameKey)}
                  </Checkbox>
                ))}
              </fieldset>
              <fieldset className="gw-flow-stack">
                <legend>{t("onboarding.freelancer.subcategories")}</legend>
                {data.taxonomy
                  .filter((s) =>
                    draft.categoryIds.includes(
                      s.categoryId as keyof typeof categories,
                    ),
                  )
                  .map((s) => (
                    <Checkbox
                      key={s.id}
                      isSelected={draft.subcategoryIds.includes(s.id)}
                      onChange={(selected) =>
                        field(
                          "subcategoryIds",
                          selected
                            ? [...draft.subcategoryIds, s.id]
                            : draft.subcategoryIds.filter((v) => v !== s.id),
                        )
                      }
                    >
                      {t(s.nameKey)}
                    </Checkbox>
                  ))}
              </fieldset>
              <Tags
                label={t("onboarding.freelancer.skills")}
                hint={t("onboarding.freelancer.skillsHint")}
                values={draft.skills}
                suggestions={data.taxonomy
                  .filter((v) =>
                    draft.categoryIds.includes(
                      v.categoryId as keyof typeof categories,
                    ),
                  )
                  .map((v) => t(v.nameKey))}
                onChange={(v) => field("skills", v)}
              />
              <Tags
                label={t("onboarding.freelancer.tools")}
                hint={t("onboarding.freelancer.toolsHint")}
                values={draft.tools}
                suggestions={[]}
                onChange={(v) => field("tools", v)}
              />
            </>
          )}
          {step === 3 && (
            <>
              <Select
                label={t("onboarding.freelancer.region")}
                selectedKey={draft.region ?? null}
                onSelectionChange={(v) =>
                  field("region", v as FreelancerProfileDraft["region"])
                }
                options={ghana_region.map((id) => ({
                  id,
                  label: t(`common.region.${id}`),
                }))}
              />
              <Input
                label={t("onboarding.client.city")}
                value={draft.city ?? ""}
                onChange={(v) => field("city", v)}
              />
              <p>{t("onboarding.freelancer.languagesHint")}</p>
              {language_code.map((code) => {
                const selected = draft.languages.find((l) => l.code === code);
                return (
                  <div key={code} className="gw-flow-grid">
                    <Checkbox
                      isSelected={!!selected}
                      onChange={(checked) =>
                        field(
                          "languages",
                          checked
                            ? [...draft.languages, { code, level: "fluent" }]
                            : draft.languages.filter((l) => l.code !== code),
                        )
                      }
                    >
                      {t(`common.language.${code}`)}
                    </Checkbox>
                    {selected && (
                      <Select
                        label={t("onboarding.extra.languageLevel")}
                        selectedKey={selected.level}
                        onSelectionChange={(v) =>
                          field(
                            "languages",
                            draft.languages.map((l) =>
                              l.code === code ? { ...l, level: String(v) } : l,
                            ),
                          )
                        }
                        options={[
                          "basic",
                          "conversational",
                          "fluent",
                          "native",
                        ].map((id) => ({
                          id,
                          label: t(`common.languageLevel.${id}`),
                        }))}
                      />
                    )}
                  </div>
                );
              })}
            </>
          )}
          {step === 4 && (
            <>
              <p>{t("onboarding.freelancer.rates.body")}</p>
              {(
                [
                  ["hourlyGuidePesewas", "hourly"],
                  ["projectFromPesewas", "project"],
                  ["monthlyFromPesewas", "monthly"],
                ] as const
              ).map(([key, label]) => (
                <MoneyInput
                  key={key}
                  label={t(`onboarding.freelancer.rates.${label}`)}
                  value={
                    draft[key] == null
                      ? null
                      : toPesewas((draft[key] / 100).toFixed(2))
                  }
                  onChange={(v) => {
                    field(key, v);
                  }}
                />
              ))}
              <p>{t("onboarding.extra.marketRates")}</p>
            </>
          )}
          {step === 5 && <HistoryEditor draft={draft} onChange={setDraft} />}
          {step === 6 && <PortfolioEditor items={data.portfolio} />}
          {step === 7 && (
            <>
              <p>{t("kyc.why.body")}</p>
              <Link
                href="/onboarding/verify"
                className="gw-button"
                data-tone="primary"
              >
                {t("kyc.why.cta")}
              </Link>
            </>
          )}
          {step === 8 && (
            <>
              <p>{t("onboarding.freelancer.review.body")}</p>
              <dl>
                <dt>{t("auth.signUp.nameLabel")}</dt>
                <dd>{name}</dd>
                <dt>{t("onboarding.freelancer.headline")}</dt>
                <dd>{draft.headline}</dd>
                <dt>{t("onboarding.freelancer.bio")}</dt>
                <dd>{draft.bio}</dd>
              </dl>
              {!!readiness?.missing.length && (
                <p role="status">
                  {t("onboarding.freelancer.review.missing", {
                    items: readiness.missing
                      .map((key) =>
                        t(missingLabels[key] ?? "errors.validation"),
                      )
                      .join(", "),
                  })}
                </p>
              )}
              {!editing && (
                <Button
                  isDisabled={!readiness?.complete || pending}
                  onPress={() =>
                    run(submitApplication, () =>
                      router.push("/onboarding/status"),
                    )
                  }
                >
                  {t("onboarding.freelancer.review.submit")}
                </Button>
              )}
            </>
          )}
          {error && (
            <p className="gw-flow-error" role="alert">
              {t(error)}
            </p>
          )}
          {saved && <p role="status">{t("common.label.saved")}</p>}
          <div className="gw-flow-actions gw-wizard-actions">
            {step > 0 && (
              <Button
                tone="outline"
                isDisabled={pending}
                onPress={() => navigate(step - 1)}
              >
                {t("common.action.back")}
              </Button>
            )}
            <Button type="submit" isPending={pending} isDisabled={pending}>
              {t(
                editing || step === 8
                  ? "common.action.save"
                  : "common.action.continue",
              )}
            </Button>
          </div>
        </fieldset>
      </form>
      {editing && <Credentials items={data.credentials} />}
    </section>
  );
}
function HistoryEditor({
  draft,
  onChange,
}: {
  draft: FreelancerProfileDraft;
  onChange: (draft: FreelancerProfileDraft) => void;
}) {
  const t = useT();
  return (
    <div className="gw-flow-stack">
      {draft.experience.map((item, index) => (
        <fieldset key={index} className="gw-flow-stack">
          <Input
            label={t("onboarding.extra.role")}
            value={item.title}
            onChange={(v) =>
              onChange({
                ...draft,
                experience: draft.experience.map((r, i) =>
                  i === index ? { ...r, title: v } : r,
                ),
              })
            }
          />
          <Input
            label={t("onboarding.extra.organisation")}
            value={item.organisation}
            onChange={(v) =>
              onChange({
                ...draft,
                experience: draft.experience.map((r, i) =>
                  i === index ? { ...r, organisation: v } : r,
                ),
              })
            }
          />
          <Input
            label={t("onboarding.extra.startDate")}
            type="date"
            value={item.startDate}
            onChange={(v) =>
              onChange({
                ...draft,
                experience: draft.experience.map((r, i) =>
                  i === index ? { ...r, startDate: v } : r,
                ),
              })
            }
          />
          <Input
            label={t("onboarding.extra.endDate")}
            type="date"
            value={item.endDate ?? ""}
            onChange={(v) =>
              onChange({
                ...draft,
                experience: draft.experience.map((r, i) =>
                  i === index ? { ...r, endDate: v || undefined } : r,
                ),
              })
            }
          />
          <Button
            tone="outline"
            onPress={() =>
              onChange({
                ...draft,
                experience: draft.experience.filter((_, i) => i !== index),
              })
            }
          >
            {t("common.action.remove")}
          </Button>
        </fieldset>
      ))}
      <Button
        tone="outline"
        onPress={() =>
          onChange({
            ...draft,
            experience: [
              ...draft.experience,
              { title: "", organisation: "", startDate: "" },
            ],
          })
        }
      >
        {t("onboarding.freelancer.experience")}
      </Button>
      {draft.education.map((item, index) => (
        <fieldset key={index} className="gw-flow-stack">
          <Input
            label={t("onboarding.extra.institution")}
            value={item.institution}
            onChange={(v) =>
              onChange({
                ...draft,
                education: draft.education.map((r, i) =>
                  i === index ? { ...r, institution: v } : r,
                ),
              })
            }
          />
          <Input
            label={t("onboarding.extra.qualification")}
            value={item.qualification}
            onChange={(v) =>
              onChange({
                ...draft,
                education: draft.education.map((r, i) =>
                  i === index ? { ...r, qualification: v } : r,
                ),
              })
            }
          />
          <Button
            tone="outline"
            onPress={() =>
              onChange({
                ...draft,
                education: draft.education.filter((_, i) => i !== index),
              })
            }
          >
            {t("common.action.remove")}
          </Button>
        </fieldset>
      ))}
      <Button
        tone="outline"
        onPress={() =>
          onChange({
            ...draft,
            education: [
              ...draft.education,
              { institution: "", qualification: "" },
            ],
          })
        }
      >
        {t("onboarding.freelancer.education")}
      </Button>
      {draft.certifications.map((item, index) => (
        <fieldset key={index} className="gw-flow-stack">
          <Input
            label={t("onboarding.freelancer.certifications")}
            value={item.name}
            onChange={(v) =>
              onChange({
                ...draft,
                certifications: draft.certifications.map((r, i) =>
                  i === index ? { ...r, name: v } : r,
                ),
              })
            }
          />
          <Input
            label={t("onboarding.extra.issuer")}
            value={item.issuer}
            onChange={(v) =>
              onChange({
                ...draft,
                certifications: draft.certifications.map((r, i) =>
                  i === index ? { ...r, issuer: v } : r,
                ),
              })
            }
          />
          <Button
            tone="outline"
            onPress={() =>
              onChange({
                ...draft,
                certifications: draft.certifications.filter(
                  (_, i) => i !== index,
                ),
              })
            }
          >
            {t("common.action.remove")}
          </Button>
        </fieldset>
      ))}
      <Button
        tone="outline"
        onPress={() =>
          onChange({
            ...draft,
            certifications: [...draft.certifications, { name: "", issuer: "" }],
          })
        }
      >
        {t("onboarding.freelancer.certifications")}
      </Button>
    </div>
  );
}
