import { DomainError } from "./errors";
declare const pesewasBrand: unique symbol;
export type Pesewas = number & { readonly [pesewasBrand]: true };
const max = BigInt(Number.MAX_SAFE_INTEGER);
export function pesewas(value: number): Pesewas {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  return value as Pesewas;
}
export function fromInteger(value: bigint): Pesewas {
  if (value < 0n || value > max) throw new DomainError("AMOUNT_OUT_OF_RANGE");
  return Number(value) as Pesewas;
}
export function toPesewas(value: string | number): Pesewas {
  const input = String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(input))
    throw new DomainError("AMOUNT_OUT_OF_RANGE");
  const [whole = "0", fraction = ""] = input.split(".");
  return fromInteger(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0")));
}
export function fromPesewas(value: number): string {
  const amount = BigInt(pesewas(value));
  return `${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`;
}
export function sumPesewas(values: readonly number[]): Pesewas {
  return fromInteger(
    values.reduce((sum, value) => sum + BigInt(pesewas(value)), 0n),
  );
}
export function formatGHS(value: number): string {
  const [whole, fraction] = fromPesewas(value).split(".");
  return `GH₵ ${Number(whole).toLocaleString("en-GH")}.${fraction}`;
}
