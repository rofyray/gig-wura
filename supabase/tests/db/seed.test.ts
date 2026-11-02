import { it, expect, afterAll } from "vitest";
import { testDatabase } from "./client";
const sql = testDatabase();
afterAll(() => sql.end());
it("seeds the seven canonical system accounts from PRD04", async () => {
  const rows = await sql<
    { id: string }[]
  >`select id from public.ledger_accounts where id in ('cash:paystack','refunds:payable','revenue:platform_fee','revenue:processing_fee','expense:paystack_collection_fees','expense:transfer_fees','suspense:unmatched')`;
  expect(rows).toHaveLength(7);
});
it("seeds the approved fee defaults", async () => {
  const rows = await sql<
    { platform_fee_bps: number; processing_fee_bps: number }[]
  >`select platform_fee_bps,processing_fee_bps from platform_config where id=1`;
  expect(rows).toEqual([{ platform_fee_bps: 1000, processing_fee_bps: 195 }]);
});
