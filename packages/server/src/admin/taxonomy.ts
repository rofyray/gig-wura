import "server-only";
import { z } from "zod";
import { eq } from "drizzle-orm";
import {
  categories,
  subcategories,
  templates,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { badge_type, template_kind } from "@gigwura/shared/enums";
import { DomainError } from "@gigwura/shared/errors";
import { adminAction } from "./action";
const key = z
  .string()
  .regex(/^[a-z][\w-]*(?:\.[\w-]+)+$/)
  .max(180);
const id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/)
  .max(100);
const reason = z.string().trim().min(10).max(2000);
export const taxonomySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("category"),
    id,
    slug: id,
    nameKey: key,
    descriptionKey: key,
    icon: id,
    sortOrder: z.number().int().min(0),
    reason,
  }),
  z.strictObject({
    kind: z.literal("subcategory"),
    id,
    categoryId: id,
    slug: id,
    nameKey: key,
    sortOrder: z.number().int().min(0),
    restrictedTo: z.enum(badge_type).nullable(),
    archived: z.boolean(),
    reason,
  }),
  z.strictObject({
    kind: z.literal("template"),
    id,
    templateKind: z.enum(template_kind),
    subcategoryId: id,
    titleKey: key,
    body: z
      .object({ categoryId: id, subcategoryId: id, descriptionKey: key })
      .catchall(key),
    reason,
  }),
]);
export function createTaxonomyActions(db?: Database | Transaction) {
  const options = { requireReason: true, ...(db ? { db } : {}) };
  return {
    save: adminAction(
      "super",
      taxonomySchema,
      async (input, { tx }) => {
        const { kind, reason: _reason, ...rest } = input;
        void _reason;
        if (kind === "category" && "icon" in rest) {
          const [before] = await tx
            .select()
            .from(categories)
            .where(eq(categories.id, input.id))
            .for("update");
          await tx
            .insert(categories)
            .values(rest)
            .onConflictDoUpdate({ target: categories.id, set: rest });
          return {
            result: { id: input.id },
            audit: {
              action: "taxonomy.category.save",
              target: { table: "categories", id: input.id },
              before,
              after: rest,
            },
          };
        }
        if (kind === "subcategory" && "archived" in rest) {
          const [before] = await tx
            .select()
            .from(subcategories)
            .where(eq(subcategories.id, input.id))
            .for("update");
          await tx
            .insert(subcategories)
            .values(rest)
            .onConflictDoUpdate({ target: subcategories.id, set: rest });
          return {
            result: { id: input.id },
            audit: {
              action: "taxonomy.subcategory.save",
              target: { table: "subcategories", id: input.id },
              before,
              after: rest,
            },
          };
        }
        if (kind === "template" && "templateKind" in rest) {
          const { templateKind, ...values } = rest;
          const [subcategory] = await tx
            .select({ categoryId: subcategories.categoryId })
            .from(subcategories)
            .where(eq(subcategories.id, rest.subcategoryId))
            .for("share");
          if (
            !subcategory ||
            rest.body.subcategoryId !== rest.subcategoryId ||
            rest.body.categoryId !== subcategory.categoryId
          )
            throw new DomainError("VALIDATION");
          const [before] = await tx
            .select()
            .from(templates)
            .where(eq(templates.id, input.id))
            .for("update");
          const after = { ...values, kind: templateKind };
          await tx
            .insert(templates)
            .values(after)
            .onConflictDoUpdate({ target: templates.id, set: after });
          return {
            result: { id: input.id },
            audit: {
              action: "taxonomy.template.save",
              target: { table: "templates", id: input.id },
              before,
              after,
            },
          };
        }
        throw new DomainError("VALIDATION");
      },
      options,
    ),
    remove: adminAction(
      "super",
      z.strictObject({
        kind: z.enum(["category", "subcategory", "template"]),
        id,
        reason,
      }),
      async (input, { tx }) => {
        const table =
          input.kind === "category"
            ? categories
            : input.kind === "subcategory"
              ? subcategories
              : templates;
        // FK RESTRICT is authoritative: callers must archive subcategories still in use.
        const rows = await tx
          .delete(table)
          .where(eq(table.id, input.id))
          .returning({ id: table.id });
        if (!rows.length) throw new DomainError("VALIDATION");
        return {
          result: { id: input.id },
          audit: {
            action: `taxonomy.${input.kind}.delete`,
            target: { table: input.kind, id: input.id },
            before: { id: input.id },
            after: null,
          },
        };
      },
      options,
    ),
  };
}
