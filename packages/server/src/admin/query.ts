import { z } from "zod";
/** Native GET forms include empty controls; preserve invalid nonempty input for validation. */
export const optionalQuery = <S extends z.ZodType>(schema: S) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    schema.optional(),
  );
export const queryPage = z.preprocess(
  (value) => (value === undefined || value === "" ? 1 : value),
  z.coerce.number().int().min(1).max(10000),
);
export function queryValues(
  raw: Record<string, string | string[] | undefined>,
) {
  return Object.fromEntries(
    Object.entries(raw).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}
