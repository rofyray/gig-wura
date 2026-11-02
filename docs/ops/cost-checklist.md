# Weekly prototype cost check

Owner: Lead. Record the date, dashboard readings, decisions and links to evidence in [the progress log](../prd/00-DRIVER.md#8-progress-log-append-only). These thresholds come from [architecture §8](../prd/02-architecture.md#8-cost-guardrails-set-up-in-p0-verified-in-p8); confirm current provider quotas before a plan change.

- [ ] Confirm Paystack remains in test mode and Smile ID remains in sandbox/mock mode.
- [ ] Record Supabase database size. Investigate growth before 400 MB; the V1 planned ceiling is 500 MB.
- [ ] Record Storage usage. Investigate before 800 MB; the planned ceiling is 1 GB. Confirm portfolio compression and per-bucket upload limits still apply.
- [ ] Record uncached and cached egress separately, plus MAU. Compare with the connected project's actual free quotas.
- [ ] Record Realtime peak connections and monthly message count. Check subscriptions close when users leave conversations.
- [ ] Confirm the prune job removes only expired webhook/rate-limit rows (30 days) and SMS logs (90 days). Confirm raw KYC payloads and images are absent.
- [ ] Record Vercel function invocations, CPU, transfer and image transformations. Check list pagination and thumbnail caching if usage grows.
- [ ] Record SMS deliveries and estimated spend against the configured daily cap. Record email count against the provider's daily and monthly caps.
- [ ] Check the sweeper's last successful run and duration. Confirm only one frequent scheduler is enabled and no batch exceeds 50 tasks or the 9-second work budget.
- [ ] Confirm daily reconciliation is enabled only after the P3 reconciler is implemented and verified.
- [ ] Check the last keepalive run and project availability. A successful request is evidence of traffic, not proof of a provider's future inactivity policy.
- [ ] Escalate any quota increase or paid plan before making the change. Live payments also require the approved Vercel commercial plan and launch gates.

## Workflow activation

The workflows are inert against staging until explicitly configured:

| Workflow            | Repository variable             | Environment `staging` configuration                                 |
| ------------------- | ------------------------------- | ------------------------------------------------------------------- |
| `cron-fallback.yml` | `ENABLE_CRON_FALLBACK=true`     | Variable `STAGING_URL`; secret `CRON_SECRET`                        |
| `keepalive.yml`     | `ENABLE_STAGING_KEEPALIVE=true` | Variable `STAGING_SUPABASE_URL`; secret `STAGING_SUPABASE_ANON_KEY` |

Enable the fallback only after the Lead records that Supabase Cron cannot be used. GitHub schedules can be delayed and are not a five-minute SLA. The fallback currently calls the sweeper only; L-PAY must add a daily reconciliation schedule when that endpoint is implemented. Do not enable both Supabase Cron and the fallback for the same work. Keepalive reads one public taxonomy ID and needs no service-role key.

## Weekly record

| Date (Africa/Accra)              | DB / Storage | Egress / MAU / Realtime | Vercel       | SMS / email  | Cron / prune | Action and owner |
| -------------------------------- | ------------ | ----------------------- | ------------ | ------------ | ------------ | ---------------- |
| 2026-11-02 | DB 14,079,667 bytes; Storage 0 bytes / 0 objects | Pending dashboard readings | Hobby; protected Preview on staging | Console only; no external deliveries | Manual sweep healthy; recurring schedule pending | Lead: no paid plan enabled; [staging evidence](../implementation/W0-staging.md) |
