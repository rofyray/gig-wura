"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  serviceDraftSchema,
  serviceSaveDraftSchema,
  type ServiceDraft,
} from "@gigwura/shared/schemas/marketplace";
import { releaseBreakdown } from "@gigwura/shared/fees";
import { formatGHS, pesewas } from "@gigwura/shared/money";
import { AppShell } from "../AppShell";
import { Button, Field } from "../../ui/primitives";
import { MoneyInput } from "../../ui/MoneyInput";
import {
  compressImage,
  ImageUploadError,
} from "../../lib/upload/compressImage";
import { createClient } from "../../lib/supabase/browser";
import { type EditorActions, serviceLinks } from "./types";
import "./services.css";
import { restoreServiceMirror, encodeServiceMirror } from "./draftMirror";
const steps = [
  "overview",
  "pricing",
  "description",
  "requirements",
  "gallery",
  "publish",
] as const;
export function ServiceEditor({
  id,
  userId,
  initial,
  initialUpdatedAt = null,
  status = "draft",
  taxonomy,
  feeBps,
  minPrice,
  maxPrice,
  actions,
}: {
  id: string;
  userId: string;
  initial?: ServiceDraft;
  initialUpdatedAt?: string | null;
  status?: string;
  taxonomy: {
    categories: { id: string; nameKey: string }[];
    subcategories: { id: string; categoryId: string; nameKey: string }[];
  };
  feeBps: number;
  minPrice: number;
  maxPrice: number;
  actions: EditorActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    storageKey = `gigwura:service:${userId}:${id}`;
  const [draft, setDraft] = useState<ServiceDraft>(
    initial ?? {
      title: "",
      categoryId: "accounting-finance",
      subcategoryId:
        taxonomy.subcategories.find(
          (s) => s.categoryId === "accounting-finance",
        )?.id ?? "",
      description: "",
      gallery: [],
      tags: [],
      billing: "one_off",
      tiers: [
        {
          key: "basic",
          name: t("services.editor.tier.basic"),
          summary: "",
          pricePesewas: minPrice,
          deliveryDays: 7,
          revisions: 1,
          features: [""],
        },
      ],
      requirements: [],
    },
  );
  const [step, setStep] = useState(0),
    [error, setError] = useState(""),
    [fields, setFields] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [exists, setExists] = useState(!!initial),
    [restored, setRestored] = useState(false),
    [confirmReview, setConfirmReview] = useState(false),
    [tagsText, setTagsText] = useState(initial?.tags.join(", ") ?? "");
  const acknowledged = useRef({ draft, version: initialUpdatedAt }),
    autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    latest = useRef(draft),
    queue = useRef<Promise<unknown>>(Promise.resolve()),
    heading = useRef<HTMLHeadingElement>(null);
  latest.current = draft;
  useEffect(() => {
    if (initial) {
      acknowledged.current = { draft: initial, version: initialUpdatedAt };
      setDraft(initial);
      setTagsText(initial.tags.join(", "));
    }
    try {
      const local = localStorage.getItem(storageKey);
      if (local) {
        const value = restoreServiceMirror(local, initialUpdatedAt);
        if (value) {
          setDraft(value);
          setTagsText(value.tags.join(", "));
        } else localStorage.removeItem(storageKey);
      }
    } catch {
      /* A denied storage permission must not prevent server-backed editing. */
    }
    setRestored(true);
  }, [storageKey, initialUpdatedAt]);
  function mirror(value: ServiceDraft) {
    try {
      const encoded = encodeServiceMirror(
        value,
        acknowledged.current.draft,
        acknowledged.current.version,
      );
      if (encoded) localStorage.setItem(storageKey, encoded);
      else localStorage.removeItem(storageKey);
    } catch {
      /* Server autosave remains available. */
    }
  }
  async function save(value: ServiceDraft, manual = false) {
    if (manual && autosaveTimer.current) clearTimeout(autosaveTimer.current);
    const parsed = serviceSaveDraftSchema.safeParse(value);
    if (!parsed.success) {
      if (manual) {
        setFields(
          Object.fromEntries(
            parsed.error.issues.map((i) => [
              i.path.join("."),
              "errors.validation",
            ]),
          ),
        );
        setError("errors.validation");
      }
      return false;
    }
    const priceErrors = Object.fromEntries(
      value.tiers.flatMap((entry, index) =>
        entry.pricePesewas < minPrice
          ? [[`tiers.${index}.pricePesewas`, "errors.milestone.amountTooSmall"]]
          : entry.pricePesewas > maxPrice
            ? [
                [
                  `tiers.${index}.pricePesewas`,
                  "errors.milestone.amountTooLarge",
                ],
              ]
            : [],
      ),
    );
    if (Object.keys(priceErrors).length) {
      if (manual) {
        setFields(priceErrors);
        setError("errors.validation");
      }
      return false;
    }
    if (status === "published" && !manual) return false;
    let okay = false;
    queue.current = queue.current
      .catch(() => undefined)
      .then(async () => {
        setSaved(false);
        try {
          const result = await actions.save({
            id,
            draft: parsed.data,
            confirmReview,
          });
          if (result.ok) {
            acknowledged.current = {
              draft: value,
              version: result.data.updatedAt.toISOString(),
            };
            mirror(latest.current);
            setExists(true);
            setSaved(true);
            setFields({});
            setError("");
            okay = true;
            if (
              status === "published" &&
              result.data.status === "pending_review"
            ) {
              try {
                localStorage.removeItem(storageKey);
              } catch {
                /* Storage permission is optional. */
              }
              router.push("/services");
              router.refresh();
            }
          } else {
            setError(result.errorKey);
            if ("fieldErrors" in result) setFields(result.fieldErrors ?? {});
          }
        } catch {
          setError("errors.generic");
        }
      });
    await queue.current;
    return okay;
  }
  useEffect(() => {
    if (!restored) return;
    mirror(draft);
    if (JSON.stringify(draft) === JSON.stringify(acknowledged.current.draft))
      return;
    autosaveTimer.current = setTimeout(() => {
      autosaveTimer.current = null;
      void save(latest.current);
    }, 800);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [draft, restored, confirmReview]);
  function update(value: Partial<ServiceDraft>) {
    setSaved(false);
    setDraft((current) => ({ ...current, ...value }));
  }
  function tier(index: number, value: Partial<ServiceDraft["tiers"][number]>) {
    update({
      tiers: draft.tiers.map((entry, i) =>
        i === index ? { ...entry, ...value } : entry,
      ),
    });
  }
  const fieldError = (path: string) =>
    fields[path]
      ? t(fields[path], {
          amount: formatGHS(
            fields[path].endsWith("amountTooLarge") ? maxPrice : minPrice,
          ),
        })
      : "";
  async function upload(file: File) {
    setBusy(true);
    setError("");
    const paths: string[] = [];
    let attached = false;
    try {
      if (draft.gallery.length >= 4)
        throw new ImageUploadError("errors.upload.tooLarge");
      if (!exists && !(await save(latest.current, true))) return;
      const files =
        file.type === "application/pdf"
          ? { image: file, thumbnail: null }
          : await compressImage(file);
      if (file.type === "application/pdf" && file.size > 5 * 1024 * 1024)
        throw new ImageUploadError("errors.upload.tooLarge");
      const client = createClient();
      for (const [blob, thumbnail] of [
        [files.image, false],
        [files.thumbnail, true],
      ] as [File | null, boolean][]) {
        if (!blob) continue;
        const response = await fetch("/api/uploads/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bucket: "service-media",
            parentId: id,
            mime: blob.type,
            size: blob.size,
            thumbnail,
          }),
        });
        const signed = (await response.json()) as {
          ok: boolean;
          errorKey?: string;
          path: string;
          token: string;
        };
        if (!response.ok || !signed.ok)
          throw new Error(signed.errorKey ?? "errors.upload.failed");
        const uploaded = await client.storage
          .from("service-media")
          .uploadToSignedUrl(signed.path, signed.token, blob, {
            contentType: blob.type,
          });
        if (uploaded.error) throw new ImageUploadError("errors.upload.failed");
        paths.push(signed.path);
      }
      const next = {
        ...latest.current,
        gallery: [
          ...latest.current.gallery,
          {
            path: paths[0]!,
            kind:
              file.type === "application/pdf"
                ? ("pdf" as const)
                : ("image" as const),
            ...(paths[1] ? { thumbPath: paths[1] } : {}),
          },
        ],
      };
      if (await save(next, true)) {
        attached = true;
        setDraft((current) => ({ ...current, gallery: next.gallery }));
      }
    } catch (e) {
      setError(
        e instanceof ImageUploadError
          ? e.errorKey
          : e instanceof Error && e.message.startsWith("errors.")
            ? e.message
            : "errors.upload.failed",
      );
    } finally {
      if (!attached && paths.length)
        await createClient().storage.from("service-media").remove(paths);
      setBusy(false);
    }
  }
  async function remove(path: string) {
    setBusy(true);
    await queue.current;
    try {
      const result = await actions.removeMedia({ serviceId: id, path });
      if (!result.ok) {
        setError(result.errorKey);
        return;
      }
      setDraft((current) => ({
        ...current,
        gallery: current.gallery.filter((i) => i.path !== path),
      }));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const parsed = serviceDraftSchema.safeParse(draft);
      if (!parsed.success) {
        setFields(
          Object.fromEntries(
            parsed.error.issues.map((i) => [
              i.path.join("."),
              "errors.validation",
            ]),
          ),
        );
        setError("errors.validation");
        return;
      }
      if (!(await save(draft, true))) return;
      const result =
        status === "published" || status === "paused"
          ? { ok: true }
          : await actions.submit({ serviceId: id });
      if (result.ok) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          /* Storage permission is optional. */
        }
        router.push("/services");
        router.refresh();
      } else if ("errorKey" in result) setError(result.errorKey);
    } finally {
      setBusy(false);
    }
  }
  function go(index: number) {
    setStep(index);
    requestAnimationFrame(() => heading.current?.focus());
  }
  const fileUrl = (path: string) =>
    createClient().storage.from("service-media").getPublicUrl(path).data
      .publicUrl;
  return (
    <AppShell
      title={t("services.editor.title")}
      mode="freelancer"
      active="account"
      links={serviceLinks}
      backHref="/services"
      actionBar={
        <div className="gw-service-actions">
          <Button
            tone="outline"
            isDisabled={busy}
            onPress={() => void save(draft, true)}
          >
            {t("common.action.saveDraft")}
          </Button>
          {step < 5 ? (
            <Button isDisabled={busy} onPress={() => go(step + 1)}>
              {t("common.action.continue")}
            </Button>
          ) : (
            <Button isDisabled={busy} onPress={() => void submit()}>
              {t("services.editor.publish.cta")}
            </Button>
          )}
        </div>
      }
    >
      <div className="gw-service-stack">
        <ol className="gw-service-steps">
          {steps.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={step === i ? "step" : undefined}
              >
                {t(`services.editor.step.${name}`)}
              </button>
            </li>
          ))}
        </ol>
        {status === "published" && (
          <div className="gw-service-warning">
            <p>{t("services.editor.significantEdit")}</p>
            <label>
              <input
                type="checkbox"
                checked={confirmReview}
                onChange={(e) => setConfirmReview(e.target.checked)}
              />
              {t("common.action.confirm")}
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="gw-error">
            {t(error, { maxMb: 5 })}
          </p>
        )}
        <p role="status" className="gw-service-meta">
          {saved
            ? t("common.label.saved")
            : busy
              ? t("common.label.saving")
              : ""}
        </p>
        <section className="gw-service-card gw-service-fields">
          <h2 ref={heading} tabIndex={-1}>
            {t(`services.editor.step.${steps[step]}`)}
          </h2>
          {step === 0 && (
            <>
              <Field
                id="service-title"
                label={t("services.editor.titleLabel")}
                hint={t("services.editor.titleHint")}
                error={fieldError("title")}
              >
                {(props) => (
                  <input
                    {...props}
                    value={draft.title}
                    maxLength={80}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                )}
              </Field>
              <Field
                id="service-category"
                label={t("services.editor.category")}
              >
                {(props) => (
                  <select
                    {...props}
                    value={draft.categoryId}
                    onChange={(e) =>
                      update({
                        categoryId: e.target
                          .value as ServiceDraft["categoryId"],
                        subcategoryId:
                          taxonomy.subcategories.find(
                            (s) => s.categoryId === e.target.value,
                          )?.id ?? "",
                      })
                    }
                  >
                    {taxonomy.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {t(c.nameKey)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field
                id="service-subcategory"
                label={t("services.editor.subcategory")}
              >
                {(props) => (
                  <select
                    {...props}
                    value={draft.subcategoryId}
                    onChange={(e) => update({ subcategoryId: e.target.value })}
                  >
                    {taxonomy.subcategories
                      .filter((c) => c.categoryId === draft.categoryId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {t(c.nameKey)}
                        </option>
                      ))}
                  </select>
                )}
              </Field>
              <Field
                id="service-tags"
                label={t("services.editor.tags")}
                hint={t("services.editor.tagsHint")}
                error={fieldError("tags")}
              >
                {(props) => (
                  <input
                    {...props}
                    value={tagsText}
                    onChange={(e) => {
                      setTagsText(e.target.value);
                      update({
                        tags: e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      });
                    }}
                  />
                )}
              </Field>
            </>
          )}
          {step === 1 && (
            <>
              {fieldError("tiers") && (
                <p className="gw-error" role="alert">
                  {fieldError("tiers")}
                </p>
              )}
              <Field
                id="service-billing"
                label={t("services.editor.billing.label")}
              >
                {(props) => (
                  <select
                    {...props}
                    value={draft.billing}
                    onChange={(e) =>
                      update({
                        billing: e.target.value as ServiceDraft["billing"],
                      })
                    }
                  >
                    {["one_off", "monthly"].map((x) => (
                      <option key={x} value={x}>
                        {t(`services.editor.billing.${x}.label`)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <p className="gw-service-meta">
                {t(`services.editor.billing.${draft.billing}.hint`)}
              </p>
              {draft.tiers.map((entry, i) => (
                <div className="gw-service-tier" key={entry.key}>
                  <h3>{t(`services.editor.tier.${entry.key}`)}</h3>
                  <Field
                    id={`tier-name-${i}`}
                    label={t("services.editor.tier.name")}
                    error={fieldError(`tiers.${i}.name`)}
                  >
                    {(props) => (
                      <input
                        {...props}
                        value={entry.name}
                        onChange={(e) => tier(i, { name: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field
                    id={`tier-summary-${i}`}
                    label={t("services.editor.tier.summary")}
                    error={fieldError(`tiers.${i}.summary`)}
                  >
                    {(props) => (
                      <input
                        {...props}
                        value={entry.summary}
                        maxLength={300}
                        onChange={(e) => tier(i, { summary: e.target.value })}
                      />
                    )}
                  </Field>
                  <MoneyInput
                    label={t(
                      draft.billing === "monthly"
                        ? "services.editor.tier.priceMonthly"
                        : "services.editor.tier.price",
                    )}
                    value={
                      entry.pricePesewas ? pesewas(entry.pricePesewas) : null
                    }
                    onChange={(value) => tier(i, { pricePesewas: value ?? 0 })}
                    error={fieldError(`tiers.${i}.pricePesewas`)}
                  />
                  <p>
                    {t("services.editor.tier.youReceive", {
                      amount: formatGHS(
                        releaseBreakdown(entry.pricePesewas, feeBps)
                          .toFreelancer,
                      ),
                      feePercent: feeBps / 100,
                    })}
                  </p>
                  <div className="gw-service-row">
                    <Field
                      id={`tier-delivery-${i}`}
                      label={t(
                        draft.billing === "monthly"
                          ? "services.editor.tier.deliveryMonthly"
                          : "services.editor.tier.delivery",
                      )}
                    >
                      {(props) => (
                        <input
                          {...props}
                          type="number"
                          min={1}
                          max={60}
                          value={entry.deliveryDays}
                          onChange={(e) =>
                            tier(i, { deliveryDays: Number(e.target.value) })
                          }
                        />
                      )}
                    </Field>
                    <Field
                      id={`tier-revisions-${i}`}
                      label={t("services.editor.tier.revisions")}
                    >
                      {(props) => (
                        <input
                          {...props}
                          type="number"
                          min={0}
                          max={10}
                          value={entry.revisions}
                          onChange={(e) =>
                            tier(i, { revisions: Number(e.target.value) })
                          }
                        />
                      )}
                    </Field>
                  </div>
                  <Field
                    id={`tier-features-${i}`}
                    label={t("services.editor.tier.features")}
                    error={fieldError(`tiers.${i}.features`)}
                  >
                    {(props) => (
                      <textarea
                        {...props}
                        value={entry.features.join("\n")}
                        onChange={(e) =>
                          tier(i, { features: e.target.value.split("\n") })
                        }
                      />
                    )}
                  </Field>
                  {i > 0 && (
                    <Button
                      tone="ghost"
                      onPress={() =>
                        update({
                          tiers: draft.tiers.filter((_, index) => index !== i),
                        })
                      }
                    >
                      {t("common.action.remove")}
                    </Button>
                  )}
                </div>
              ))}
              {draft.tiers.length < 3 && (
                <Button
                  tone="outline"
                  onPress={() => {
                    update({
                      tiers: (["basic", "standard", "premium"] as const).map(
                        (key, index) =>
                          draft.tiers.find((item) => item.key === key) ?? {
                            key,
                            name: t(`services.editor.tier.${key}`),
                            summary: "",
                            pricePesewas:
                              draft.tiers[0]!.pricePesewas + index * minPrice,
                            deliveryDays: 7,
                            revisions: 1,
                            features: [""],
                          },
                      ),
                    });
                  }}
                >
                  {t("services.editor.tiers.useThree")}
                </Button>
              )}
            </>
          )}
          {step === 2 && (
            <Field
              id="service-description"
              label={t("services.editor.description")}
              hint={t("services.editor.descriptionHint")}
              error={fieldError("description")}
            >
              {(props) => (
                <textarea
                  {...props}
                  value={draft.description}
                  maxLength={1500}
                  onChange={(e) => update({ description: e.target.value })}
                />
              )}
            </Field>
          )}
          {step === 3 && (
            <>
              <p>{t("services.editor.requirements.body")}</p>
              {draft.requirements.map((question, i) => (
                <div className="gw-service-tier" key={question.id}>
                  <Field
                    id={`question-${i}`}
                    error={fieldError(`requirements.${i}.prompt`)}
                    label={`${t("services.editor.requirements.title")} ${i + 1}`}
                  >
                    {(props) => (
                      <input
                        {...props}
                        value={question.prompt}
                        maxLength={300}
                        onChange={(e) =>
                          update({
                            requirements: draft.requirements.map((q, n) =>
                              n === i ? { ...q, prompt: e.target.value } : q,
                            ),
                          })
                        }
                      />
                    )}
                  </Field>
                  <select
                    aria-label={t("services.editor.requirements.title")}
                    value={question.type}
                    onChange={(e) => {
                      const type = e.target.value as "text" | "choice" | "file";
                      update({
                        requirements: draft.requirements.map((q, n) =>
                          n === i
                            ? ({
                                id: q.id,
                                prompt: q.prompt,
                                required: q.required,
                                type,
                                ...(type === "choice"
                                  ? { options: ["", ""] }
                                  : {}),
                              } as ServiceDraft["requirements"][number])
                            : q,
                        ),
                      });
                    }}
                  >
                    {["text", "choice", "file"].map((x) => (
                      <option key={x} value={x}>
                        {t(`services.editor.requirements.type.${x}`)}
                      </option>
                    ))}
                  </select>
                  {question.type === "choice" && (
                    <textarea
                      aria-label={t("services.editor.requirements.type.choice")}
                      value={question.options.join("\n")}
                      onChange={(e) =>
                        update({
                          requirements: draft.requirements.map((q, n) =>
                            n === i
                              ? {
                                  ...question,
                                  options: e.target.value.split("\n"),
                                }
                              : q,
                          ),
                        })
                      }
                    />
                  )}
                  {fieldError(`requirements.${i}.options`) && (
                    <p className="gw-error" role="alert">
                      {fieldError(`requirements.${i}.options`)}
                    </p>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={question.required}
                      onChange={(e) =>
                        update({
                          requirements: draft.requirements.map((q, n) =>
                            n === i ? { ...q, required: e.target.checked } : q,
                          ),
                        })
                      }
                    />
                    {t("services.editor.requirements.required")}
                  </label>
                  <Button
                    tone="ghost"
                    onPress={() =>
                      update({
                        requirements: draft.requirements.filter(
                          (_, n) => n !== i,
                        ),
                      })
                    }
                  >
                    {t("common.action.remove")}
                  </Button>
                </div>
              ))}
              <Button
                tone="outline"
                isDisabled={draft.requirements.length >= 10}
                onPress={() =>
                  update({
                    requirements: [
                      ...draft.requirements,
                      {
                        id: crypto.randomUUID(),
                        type: "text",
                        prompt: "",
                        required: true,
                      },
                    ],
                  })
                }
              >
                {t("services.editor.requirements.add")}
              </Button>
            </>
          )}
          {step === 4 && (
            <>
              <p>{t("services.editor.gallery.body")}</p>
              {fieldError("gallery") && (
                <p className="gw-error" role="alert">
                  {fieldError("gallery")}
                </p>
              )}
              <label className="gw-button" data-tone="outline">
                {t("common.action.upload")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={busy || draft.gallery.length >= 4}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void upload(file);
                    e.target.value = "";
                  }}
                />
              </label>
              <div className="gw-service-gallery">
                {draft.gallery.map((item, i) => (
                  <figure key={item.path}>
                    {item.kind === "image" ? (
                      <img
                        src={fileUrl(item.thumbPath ?? item.path)}
                        alt={`${draft.title} ${i + 1}`}
                        loading="lazy"
                      />
                    ) : (
                      <a
                        href={fileUrl(item.path)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        PDF {i + 1}
                      </a>
                    )}
                    <Button
                      tone="ghost"
                      isDisabled={busy}
                      onPress={() => void remove(item.path)}
                    >
                      {t("common.action.remove")}
                    </Button>
                  </figure>
                ))}
              </div>
            </>
          )}
          {step === 5 && (
            <>
              <p>{t("services.editor.publish.body")}</p>
              <h3>{draft.title}</h3>
              <p>{draft.description}</p>
              {draft.tiers.map((entry) => (
                <p key={entry.key}>
                  {entry.name} · {formatGHS(entry.pricePesewas)} ·{" "}
                  {t("common.label.deliveryDays", {
                    count: entry.deliveryDays,
                  })}
                </p>
              ))}
            </>
          )}
        </section>
        {step > 0 && (
          <Button tone="ghost" onPress={() => go(step - 1)}>
            {t("common.action.back")}
          </Button>
        )}
      </div>
    </AppShell>
  );
}
