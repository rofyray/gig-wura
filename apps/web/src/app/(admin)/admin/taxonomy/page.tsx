import { getTranslations } from "next-intl/server";
import { getDatabase, categories, subcategories, templates } from "@gigwura/db";
import { getAdminContext } from "../../../../server/admin/context";
import { saveTaxonomy, deleteTaxonomy } from "../../../../server/admin/actions";
import { JsonEditor } from "../../_components/json-editor";
export default async function TaxonomyPage() {
  await getAdminContext("super");
  const t = await getTranslations("admin.taxonomyEditor");
  const all = await getTranslations();
  const db = getDatabase();
  const [cats, subs, temps] = await Promise.all([
    db.select().from(categories).orderBy(categories.sortOrder),
    db.select().from(subcategories).orderBy(subcategories.sortOrder),
    db.select().from(templates),
  ]);
  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("hint")}</p>
      {cats.map(({ createdAt, ...row }) => (
        <details key={row.id} data-created-at={createdAt.toISOString()}>
          <summary>
            {all.has(row.nameKey)
              ? all(row.nameKey)
              : t("missing", { key: row.nameKey })}
          </summary>
          <JsonEditor
            initial={{ kind: "category", ...row, reason: "" }}
            action={saveTaxonomy}
          />
        </details>
      ))}
      {subs.map(({ createdAt, ...row }) => (
        <details key={row.id} data-created-at={createdAt.toISOString()}>
          <summary>
            {all.has(row.nameKey)
              ? all(row.nameKey)
              : t("missing", { key: row.nameKey })}
          </summary>
          <JsonEditor
            initial={{ kind: "subcategory", ...row, reason: "" }}
            action={saveTaxonomy}
          />
        </details>
      ))}
      {temps.map(({ createdAt, kind, ...row }) => (
        <details key={row.id} data-created-at={createdAt.toISOString()}>
          <summary>
            {all.has(row.titleKey)
              ? all(row.titleKey)
              : t("missing", { key: row.titleKey })}
          </summary>
          <JsonEditor
            initial={{
              kind: "template",
              templateKind: kind,
              ...row,
              reason: "",
            }}
            action={saveTaxonomy}
          />
        </details>
      ))}
      <h2>{t("create")}</h2>
      <JsonEditor
        initial={{
          kind: "subcategory",
          id: "",
          categoryId: cats[0]?.id ?? "",
          slug: "",
          nameKey: "",
          sortOrder: 0,
          restrictedTo: null,
          archived: false,
          reason: "",
        }}
        action={saveTaxonomy}
      />
      <h2>{t("delete")}</h2>
      <JsonEditor
        initial={{ kind: "subcategory", id: "", reason: "" }}
        action={deleteTaxonomy}
      />
    </>
  );
}
