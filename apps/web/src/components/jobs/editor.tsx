"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { z } from "zod";
import {
  jobDraftSchema,
  type JobDraft,
} from "@gigwura/shared/schemas/marketplace";
import { ghana_region, language_code } from "@gigwura/shared/enums";
import { categories } from "@gigwura/shared/categories";
import { formatGHS, pesewas } from "@gigwura/shared/money";
import { Button, Input, Textarea } from "@/ui/primitives";
import { MoneyInput } from "@/ui/MoneyInput";
import type {
  saveDraft as SaveDraftAction,
  postJob as PostJobAction,
} from "@/server/jobs/actions";
import { JobAttachments } from "./attachments";
const localDraftSchema = jobDraftSchema.safeExtend({
  title: z.string().max(100),
  description: z.string().max(5000),
});
const draftMirrorSchema = z.object({
  version: z.literal(1),
  draft: localDraftSchema,
  jobId: z.uuid().nullable(),
  skillsText: z.string(),
  dirty: z.boolean(),
});
const parseSkills = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
type Taxonomy = { id: string; categoryId: string; nameKey: string };
type Template = { id: string; titleKey: string; body: unknown };
export function JobEditor({
  taxonomy,
  templates,
  minimum,
  userId,
  saveDraft,
  postJob,
  initialDraft,
  initialId,
}: {
  taxonomy: Taxonomy[];
  templates: Template[];
  minimum: number;
  userId: string;
  saveDraft: typeof SaveDraftAction;
  postJob: typeof PostJobAction;
  initialDraft?: JobDraft;
  initialId?: string;
}) {
  const t = useTranslations(),
    router = useRouter();
  const initial: JobDraft = {
    title: "",
    description: "",
    categoryId: "accounting-finance",
    subcategoryId:
      taxonomy.find((s) => s.categoryId === "accounting-finance")?.id ?? "",
    skills: [],
    contractType: "milestones",
    budgetKind: "fixed",
    budgetMinPesewas: minimum,
    budgetMaxPesewas: minimum,
    experienceLevel: "intermediate",
    visibility: "public",
    locationMode: "remote",
    languagePrefs: ["en"],
    attachments: [],
  };
  const [draft, setDraft] = useState(initialDraft ?? initial),
    [skillsText, setSkillsText] = useState(
      (initialDraft?.skills ?? []).join(", "),
    ),
    [hydrated, setHydrated] = useState(false),
    [step, setStep] = useState(0),
    [jobId, setJobId] = useState<string | null>(initialId ?? null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [errors, setErrors] = useState<Record<string, string>>({});
  const saved = useRef(initialDraft ? JSON.stringify(initialDraft) : ""),
    saving = useRef<Promise<string | null>>(Promise.resolve(null)),
    latest = useRef(draft),
    latestSkills = useRef(skillsText),
    draftId = useRef<string | null>(initialId ?? null);
  const mirrorKey = (id: string | null) =>
    `gigwura:job-draft:v1:${userId}:${id ?? "new"}`;
  const key = mirrorKey(initialId ?? null);
  function mirror(value: JobDraft, id: string | null) {
    try {
      const stored = JSON.stringify({
        version: 1,
        draft: value,
        jobId: id,
        skillsText: latestSkills.current,
        dirty:
          JSON.stringify({
            ...value,
            skills: parseSkills(latestSkills.current),
          }) !== saved.current,
      });
      localStorage.setItem(key, stored);
      if (id) localStorage.setItem(mirrorKey(id), stored);
    } catch {
      /* Keep the form usable without local storage. */
    }
  }
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        const parsed = draftMirrorSchema.safeParse(JSON.parse(stored));
        if (
          parsed.success &&
          (!initialId || (parsed.data.jobId === initialId && parsed.data.dirty))
        ) {
          setDraft(parsed.data.draft);
          latest.current = parsed.data.draft;
          setSkillsText(parsed.data.skillsText);
          latestSkills.current = parsed.data.skillsText;
          setJobId(parsed.data.jobId);
          draftId.current = parsed.data.jobId;
        }
      }
    } catch {
      /* Storage may be unavailable. */
    } finally {
      setHydrated(true);
    }
  }, [key, initialId]);
  async function persist(value: JobDraft, manual = false) {
    const candidate = { ...value, skills: parseSkills(latestSkills.current) };
    const result = jobDraftSchema.safeParse(candidate);
    if (!result.success) {
      if (manual)
        setErrors(
          Object.fromEntries(
            result.error.issues.map((i) => [
              String(i.path[0]),
              "errors.validation",
            ]),
          ),
        );
      return null;
    }
    if (manual) setBusy(true);
    const operation = saving.current.then(async () => {
      if (saved.current === JSON.stringify(candidate) && draftId.current) {
        if (manual) setBusy(false);
        return draftId.current;
      }
      setMessage("common.label.saving");
      try {
        const response = await saveDraft({
          draft: candidate,
          ...(draftId.current ? { jobId: draftId.current } : {}),
        });
        if (!response.ok) {
          setMessage(response.errorKey);
          return null;
        }
        draftId.current = response.data.id;
        setJobId(response.data.id);
        saved.current = JSON.stringify(candidate);
        // An older in-flight save must not overwrite edits made while it ran.
        mirror(latest.current, response.data.id);
        setMessage("common.label.saved");
        return response.data.id;
      } catch {
        setMessage("errors.generic");
        return null;
      } finally {
        if (manual) setBusy(false);
      }
    });
    saving.current = operation;
    return operation;
  }
  useEffect(() => {
    if (!hydrated) return;
    latest.current = draft;
    mirror(draft, draftId.current);
    const timer = setTimeout(() => {
      const candidate = { ...draft, skills: parseSkills(latestSkills.current) };
      if (JSON.stringify(candidate) !== saved.current) void persist(draft);
    }, 800);
    return () => clearTimeout(timer);
  }, [draft, skillsText, key, hydrated]);
  function update<K extends keyof JobDraft>(field: K, value: JobDraft[K]) {
    setDraft((d) => ({ ...d, [field]: value }));
    setErrors((e) => ({ ...e, [field]: "" }));
  }
  async function submit() {
    setBusy(true);
    const id = await persist(latest.current, true);
    if (!id) {
      setBusy(false);
      return;
    }
    setBusy(true);
    const result = await postJob({ jobId: id });
    if (result.ok) {
      try {
        localStorage.removeItem(mirrorKey(id));
        const newKey = mirrorKey(null);
        const stored = localStorage.getItem(newKey);
        if (stored) {
          const parsed = draftMirrorSchema.safeParse(JSON.parse(stored));
          if (parsed.success && parsed.data.jobId === id)
            localStorage.removeItem(newKey);
        }
      } catch {
        /* The server already saved the job. */
      }
      router.push(`/jobs/${id}`);
      router.refresh();
    } else {
      setMessage(result.errorKey);
      setBusy(false);
    }
  }
  const steps = ["basics", "budget", "preferences", "review"] as const;
  const error = (field: string) =>
    errors[field] ? { error: t(errors[field]) } : {};
  return (
    <div className="job-form">
      <ol className="job-steps">
        {steps.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              aria-current={step === i ? "step" : undefined}
              onClick={() => setStep(i)}
            >
              {t(`jobs.post.step.${s}`)}
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && (
        <>
          <section className="job-panel job-stack">
            <h2>{t("jobs.post.templates.title")}</h2>
            <p>{t("jobs.post.templates.body")}</p>
            <label className="job-label">
              {t("jobs.post.templates.title")}
              <select
                className="job-control"
                disabled={!hydrated}
                value={draft.templateId ?? ""}
                onChange={(e) => {
                  const template = templates.find(
                    (v) => v.id === e.target.value,
                  );
                  const body = z
                    .object({
                      descriptionKey: z.string(),
                      categoryId: jobDraftSchema.shape.categoryId,
                      subcategoryId: z.string(),
                    })
                    .safeParse(template?.body);
                  if (template && body.success)
                    setDraft((d) => ({
                      ...d,
                      templateId: template.id,
                      title: t(template.titleKey),
                      description: t(body.data.descriptionKey),
                      categoryId: body.data.categoryId,
                      subcategoryId: body.data.subcategoryId,
                    }));
                  else {
                    setDraft(initial);
                    setSkillsText("");
                    latestSkills.current = "";
                  }
                }}
              >
                <option value="">{t("jobs.post.templates.blank")}</option>
                {templates.map((v) => (
                  <option key={v.id} value={v.id}>
                    {t(v.titleKey)}
                  </option>
                ))}
              </select>
            </label>
          </section>
          <Input
            label={t("jobs.post.titleLabel")}
            value={draft.title}
            onChange={(v) => update("title", v)}
            maxLength={100}
            placeholder={t("jobs.post.titleExample")}
            {...error("title")}
          />
          <Textarea
            label={t("jobs.post.description")}
            hint={t("jobs.post.descriptionHint")}
            value={draft.description}
            onChange={(v) => update("description", v)}
            maxLength={5000}
            {...error("description")}
          />
          <label className="job-label">
            {t("jobs.feed.category")}
            <select
              className="job-control"
              value={draft.subcategoryId}
              onChange={(e) => {
                const sub = taxonomy.find((s) => s.id === e.target.value);
                if (sub)
                  setDraft((d) => ({
                    ...d,
                    categoryId: sub.categoryId as JobDraft["categoryId"],
                    subcategoryId: sub.id,
                  }));
              }}
            >
              {Object.entries(categories).map(([id, c]) => (
                <optgroup key={id} label={t(c.nameKey)}>
                  {taxonomy
                    .filter((s) => s.categoryId === id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {t(s.nameKey)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <Input
            label={t("jobs.post.skills")}
            value={skillsText}
            onChange={(value) => {
              latestSkills.current = value;
              setSkillsText(value);
              setErrors((e) => ({ ...e, skills: "" }));
            }}
            onBlur={() => update("skills", parseSkills(latestSkills.current))}
            {...error("skills")}
          />
        </>
      )}
      {step === 1 && (
        <>
          <label className="job-label">
            {t("jobs.post.contractType.label")}
            <select
              className="job-control"
              value={draft.contractType}
              onChange={(e) => {
                const monthly = e.target.value === "monthly";
                setDraft((d) => ({
                  ...d,
                  contractType: monthly ? "monthly" : "milestones",
                  budgetKind: monthly ? "monthly" : "fixed",
                  budgetMaxPesewas: d.budgetMinPesewas,
                }));
              }}
            >
              {["milestones", "monthly"].map((v) => (
                <option key={v} value={v}>
                  {t(`jobs.post.contractType.${v}.label`)}
                </option>
              ))}
            </select>
          </label>
          {draft.contractType === "milestones" && (
            <label className="job-label">
              {t("jobs.post.step.budget")}
              <select
                className="job-control"
                value={draft.budgetKind}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    budgetKind: e.target.value as "fixed" | "range",
                    budgetMaxPesewas: d.budgetMinPesewas,
                  }))
                }
              >
                {["fixed", "range"].map((v) => (
                  <option key={v} value={v}>
                    {t(`jobs.post.budget.${v}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="job-fields">
            <MoneyInput
              label={t("jobs.post.budget.min")}
              value={pesewas(draft.budgetMinPesewas)}
              onChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  budgetMinPesewas: v ?? 0,
                  ...(d.budgetKind !== "range"
                    ? { budgetMaxPesewas: v ?? 0 }
                    : {}),
                }))
              }
              {...error("budgetMinPesewas")}
            />
            {draft.budgetKind === "range" && (
              <MoneyInput
                label={t("jobs.post.budget.max")}
                value={pesewas(draft.budgetMaxPesewas)}
                onChange={(v) => update("budgetMaxPesewas", v ?? 0)}
                {...error("budgetMaxPesewas")}
              />
            )}
          </div>
          {draft.contractType === "milestones" && (
            <p className="job-note">{t("jobs.post.milestoneHint")}</p>
          )}
          <div className="job-fields">
            <label className="job-label">
              {t("jobs.post.startBy")}
              <input
                className="job-control"
                type="date"
                value={draft.startBy ?? ""}
                onChange={(e) => update("startBy", e.target.value || undefined)}
              />
            </label>
            <label className="job-label">
              {t("jobs.post.duration")}
              <input
                className="job-control"
                type="number"
                min={1}
                max={3650}
                value={draft.durationDays ?? ""}
                onChange={(e) =>
                  update(
                    "durationDays",
                    e.target.value ? Number(e.target.value) : undefined,
                  )
                }
              />
            </label>
          </div>
          <label className="job-label">
            {t("jobs.post.experience.label")}
            <select
              className="job-control"
              value={draft.experienceLevel}
              onChange={(e) =>
                update(
                  "experienceLevel",
                  e.target.value as JobDraft["experienceLevel"],
                )
              }
            >
              {["entry", "intermediate", "expert"].map((v) => (
                <option key={v} value={v}>
                  {t(`jobs.post.experience.${v}`)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {step === 2 && (
        <>
          <label className="job-label">
            {t("jobs.post.visibility.label")}
            <select
              className="job-control"
              value={draft.visibility}
              onChange={(e) =>
                update("visibility", e.target.value as JobDraft["visibility"])
              }
            >
              {["public", "invite_only"].map((v) => (
                <option key={v} value={v}>
                  {t(`jobs.post.visibility.${v}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="job-label">
            {t("jobs.post.location.label")}
            <select
              className="job-control"
              value={draft.locationMode}
              onChange={(e) =>
                update(
                  "locationMode",
                  e.target.value as JobDraft["locationMode"],
                )
              }
            >
              <option value="remote">{t("jobs.post.location.remote")}</option>
              <option value="onsite_possible">
                {t("jobs.post.location.onsite_possible", {
                  region: draft.locationRegion
                    ? t(`common.region.${draft.locationRegion}`)
                    : t("jobs.feed.region"),
                })}
              </option>
            </select>
          </label>
          <label className="job-label">
            {t("jobs.feed.region")}
            <select
              className="job-control"
              value={draft.locationRegion ?? ""}
              onChange={(e) =>
                update(
                  "locationRegion",
                  (e.target.value || undefined) as JobDraft["locationRegion"],
                )
              }
            >
              <option value="">{t("common.label.optional")}</option>
              {ghana_region.map((v) => (
                <option key={v} value={v}>
                  {t(`common.region.${v}`)}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="job-offer-fields">
            <legend>{t("jobs.post.languages")}</legend>
            <div className="job-fields">
              {language_code.map((v) => (
                <label key={v} className="job-check">
                  <input
                    type="checkbox"
                    checked={draft.languagePrefs.includes(v)}
                    onChange={(e) =>
                      update(
                        "languagePrefs",
                        e.target.checked
                          ? [...draft.languagePrefs, v]
                          : draft.languagePrefs.filter((x) => x !== v),
                      )
                    }
                  />
                  {t(`common.language.${v}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <JobAttachments
            jobId={jobId}
            value={draft.attachments}
            onChange={(v) => update("attachments", v)}
          />
        </>
      )}
      {step === 3 && (
        <section className="job-panel job-stack">
          <h2>{t("jobs.post.review.title")}</h2>
          <h3>{draft.title}</h3>
          <p className="job-description">{draft.description}</p>
          <p className="job-money">
            {formatGHS(draft.budgetMinPesewas)}
            {draft.budgetKind === "range" && (
              <> / {formatGHS(draft.budgetMaxPesewas)}</>
            )}
          </p>
          <p>{t(`jobs.post.visibility.${draft.visibility}`)}</p>
          <p>{t("jobs.post.review.body")}</p>
          <Button isDisabled={busy} onPress={() => void submit()}>
            {t("jobs.post.submit")}
          </Button>
        </section>
      )}
      {message && (
        <p
          aria-live="polite"
          className={message.startsWith("errors.") ? "job-error" : "job-muted"}
        >
          {t(message)}
        </p>
      )}
      <footer className="job-footer">
        <Button
          tone="outline"
          onPress={() => void persist(draft, true)}
          isDisabled={busy}
        >
          {t("common.action.saveDraft")}
        </Button>
        <div className="job-actions">
          {step > 0 && (
            <Button tone="ghost" onPress={() => setStep(step - 1)}>
              {t("common.action.back")}
            </Button>
          )}
          {step < 3 && (
            <Button onPress={() => setStep(step + 1)}>
              {t("common.action.continue")}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
