import { it, expect } from "vitest";
import { DomainError, errorCopyKey, errorCopyKeys } from "./errors";
it("preserves structured errors and maps every code", () => {
  for (const code of Object.keys(
    errorCopyKeys,
  ) as (keyof typeof errorCopyKeys)[]) {
    const error = new DomainError(code, { id: "test" });
    expect(errorCopyKey(error.code)).toMatch(/^errors\./);
    expect(error.params).toEqual({ id: "test" });
  }
});
