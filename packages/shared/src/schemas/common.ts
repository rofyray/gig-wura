import { z } from "zod";
export const idSchema = z.uuid();
export const pesewasSchema = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER);
export const positivePesewasSchema = pesewasSchema.min(1);
export const dateSchema = z.iso.date();
export const phoneSchema = z.string().regex(/^\+233\d{9}$/);
export const httpUrlSchema = z.url({ protocol: /^https?$/ }).max(2048);
// Storage paths are references, never signed URLs. Services must check ownership.
export const storagePathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (path) =>
      !path.startsWith("/") &&
      !path.includes(":") &&
      !path.includes("\\") &&
      !/[%?#]/.test(path) &&
      !Array.from(path).some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      ) &&
      !path
        .split("/")
        .some((part) => part === ".." || part === "." || part === ""),
    "Invalid storage path",
  );
export const attachmentSchema = z.strictObject({
  path: storagePathSchema,
  name: z.string().min(1).max(255),
  size: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
  mime: z.string().min(1).max(120),
});
export const categoryIdSchema = z.enum([
  "accounting-finance",
  "digital-marketing",
  "admin-va",
]);
export const shortTextSchema = z.string().trim().min(1).max(120);
export const tagsSchema = z
  .array(shortTextSchema)
  .max(15)
  .refine(
    (items) => new Set(items.map((s) => s.toLowerCase())).size === items.length,
    "Duplicate values",
  );
