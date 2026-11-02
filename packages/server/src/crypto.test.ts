import { afterEach, expect, it, vi } from "vitest";
import { hashIdentifier, verifyHmacHex } from "./crypto";

afterEach(() => vi.unstubAllEnvs());

it("requires a private pepper and produces stable non-reversible identifiers", () => {
  vi.stubEnv("HASH_PEPPER", "");
  expect(() => hashIdentifier("+233241234567")).toThrow("HASH_PEPPER");
  const value = hashIdentifier("+233241234567", "a".repeat(32));
  expect(value).toMatch(/^[a-f0-9]{64}$/);
  expect(value).toBe(hashIdentifier("+233241234567", "a".repeat(32)));
  expect(value).not.toBe(hashIdentifier("+233241234567", "b".repeat(32)));
  expect(value).not.toBe(hashIdentifier("+233241234568", "a".repeat(32)));
});

it("verifies the RFC 4231 SHA-256 and SHA-512 test vectors", () => {
  const message = Buffer.from("what do ya want for nothing?");
  const vectors = {
    sha256: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    sha512:
      "164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737",
  } as const;
  for (const algorithm of ["sha256", "sha512"] as const) {
    const signature = vectors[algorithm];
    expect(verifyHmacHex(message, signature, "Jefe", algorithm)).toBe(true);
    expect(
      verifyHmacHex(Buffer.from("changed"), signature, "Jefe", algorithm),
    ).toBe(false);
    for (const invalid of [
      null,
      "",
      signature.slice(1),
      "g".repeat(signature.length),
    ])
      expect(verifyHmacHex(message, invalid, "Jefe", algorithm)).toBe(false);
  }
  expect(() => verifyHmacHex(message, null, "", "sha256")).toThrow("secret");
});
