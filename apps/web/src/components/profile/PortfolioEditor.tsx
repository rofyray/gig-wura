"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import { Input, Textarea, Button, Field } from "@/ui/primitives";

import { uploadProfileFile } from "./upload";
import { useAction } from "@/components/auth/useAction";
import type { OnboardingData } from "@/components/onboarding/load";
export function PortfolioEditor({
  items,
}: {
  items: OnboardingData["portfolio"];
}) {
  const { savePortfolioItem, deletePortfolioItem, reorderPortfolio } =
    useActions().users;
  const t = useT(),
    router = useRouter();
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [link, setLink] = useState(""),
    [files, setFiles] = useState<File[]>([]);
  const { error, pending, run } = useAction();
  function reorder(index: number, offset: number) {
    const order = items.map((i) => i.id);
    const other = index + offset;
    if (other < 0 || other >= order.length) return;
    [order[index], order[other]] = [order[other]!, order[index]!];
    run(
      () => reorderPortfolio(order),
      () => router.refresh(),
    );
  }
  return (
    <section className="gw-flow-stack">
      <h2>{t("onboarding.freelancer.portfolio.title")}</h2>
      <p>{t("onboarding.freelancer.portfolio.body")}</p>
      <p>{t("profile.portfolio.blurNote")}</p>
      {items.map((item, index) => (
        <article key={item.id} className="gw-flow-card">
          <h3>{item.title}</h3>
          <p>{item.description}</p>
          <div className="gw-flow-actions">
            <Button
              tone="outline"
              isDisabled={index === 0 || pending}
              onPress={() => reorder(index, -1)}
              aria-label={t("onboarding.extra.moveUp")}
            >
              {t("onboarding.extra.moveUp")}
            </Button>
            <Button
              tone="outline"
              isDisabled={index === items.length - 1 || pending}
              onPress={() => reorder(index, 1)}
            >
              {t("onboarding.extra.moveDown")}
            </Button>
            <Button
              tone="danger"
              isDisabled={pending}
              onPress={() =>
                run(
                  () => deletePortfolioItem(item.id),
                  () => router.refresh(),
                )
              }
            >
              {t("common.action.delete")}
            </Button>
          </div>
        </article>
      ))}
      <p>{t("profile.portfolio.limit", { max: 12 })}</p>
      {items.length < 12 && (
        <fieldset disabled={pending} className="gw-flow-stack">
          <Input
            label={t("profile.portfolio.title")}
            value={title}
            onChange={setTitle}
            maxLength={120}
          />
          <Textarea
            label={t("profile.portfolio.description")}
            value={description}
            onChange={setDescription}
            maxLength={1200}
          />
          <Input
            label={t("profile.portfolio.link")}
            type="url"
            value={link}
            onChange={setLink}
          />
          <Field id="portfolio-file" label={t("common.action.upload")}>
            {(props) => (
              <input
                {...props}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              />
            )}
          </Field>
          <Button
            isDisabled={!title || (!link && !files.length) || files.length > 10}
            isPending={pending}
            onPress={() =>
              run(
                async () => {
                  const id = crypto.randomUUID();
                  const media = [];
                  for (const file of files)
                    media.push(await uploadProfileFile(file, "portfolio", id));
                  return savePortfolioItem({
                    title,
                    description,
                    media,
                    ...(link ? { link } : {}),
                  });
                },
                () => {
                  setTitle("");
                  setDescription("");
                  setLink("");
                  setFiles([]);
                  router.refresh();
                },
              )
            }
          >
            {t("onboarding.freelancer.portfolio.add")}
          </Button>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="gw-flow-error">
          {t(error)}
        </p>
      )}
    </section>
  );
}
