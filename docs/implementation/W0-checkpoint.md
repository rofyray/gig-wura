# W0 implementation checkpoint

**Historical first slice.** See [the 2026-11-02 continuation](W0-continuation.md) for current behavior, evidence and remaining work.

Date: 2026-11-01 (America/Los_Angeles). Lead owns W0. Private repository: [rofyray/gig-wura](https://github.com/rofyray/gig-wura).

**W0 is in progress. Contracts Freeze is not met. W1 briefs are prepared, but no W1 lane has launched.** No `shared@1.0` tag is present. Task checkboxes remain open because the phase-level acceptance criteria extend beyond this first implementation slice.

## Implemented and exercised

- pnpm/Turborepo workspace, strict TypeScript, ESLint, formatting, commit hook and direct client/server import boundary check.
- Next.js 16.4.3 scaffold, nonce-based CSP, root/offline catalogue placeholders, manifest/icon, Save-Data hook and database health endpoint. No finished product screens.
- 1,251 approved copy entries generated from the deck, namespace-aware literal translation checks, error map, Accra dates and integer cedi formatting.
- Safe integer money/fee helpers with BigInt intermediates; all shared enums and 13 transition tables. These are state transitions only; domain authorization guards remain with W1 services.
- Initial Drizzle schema for 49 tables, foreign keys, key checks/indexes, Supabase types and three migrations. RLS enabled everywhere; explicit grants restrict client writes to allowed columns.
- Auth-user bootstrap; update timestamps; profile-handle lock; portfolio cap; config history; token bucket; search triggers; balanced/append-only ledger triggers; safe public profile projections and server-only wallet view.
- Injectable server action wrapper, structured redaction logger, clock and fail-closed cron bearer checks. Authorized cron requests still return 501 until queue/reconciliation work exists.
- Local Supabase on 563xx ports, foundation categories/config/system-ledger seed, isolated RLS/integration harness and CI/Playwright scaffolding.
- W0 CI helper ran in its own worktree/branch; its integration was checked locally. Five [W1 lane briefs](W1-launch.md) define exclusive paths, interface names and acceptance evidence.

## Verification evidence

| Check | Observed result | Limit |
|---|---|---|
| `pnpm verify` | Passed typecheck, lint, copy, unit tests, production build, RLS and DB tests | Existing checks do not cover all P0 acceptance criteria |
| Final `pnpm test:coverage` | 608 unit tests; money/fees 100% branches, functions, statements, lines | Pure state tests do not prove service authorization/concurrency |
| `pnpm test:rls` | 12 tests passed against local Supabase | Users/profiles/credentials/blocks/invites covered; full matrix and storage remain pending |
| Final `pnpm test:db` | 9 tests passed: schema/enum parity, ledger rollback/balance, rate-limit concurrency, canonical seed | Not complete trigger/concurrency coverage |
| `pnpm e2e` | 27 smoke checks passed across 360px Android, Pixel 7 and desktop Chromium | Placeholder/CSP/offline-route/cron-denial checks; not J1–J8 or real offline caching |
| `pnpm db:check` | Passed | Does not prove full PRD schema parity |
| `supabase db reset` | Migrations and seed applied to an empty local database | No staging migration applied |
| Independent review | Two discoverers and separate validator; three review rounds; targeted confirmed findings resolved | Not a full security audit |
| GitHub Actions | [Verify](https://github.com/rofyray/gig-wura/actions/runs/41407638295) and [E2E](https://github.com/rofyray/gig-wura/actions/runs/41407638251) passed on `f95748d` | Initial foundation checks; W0 exit criteria remain open |

A direct client/server import canary was rejected by the lint boundary check. The built client JavaScript contained none of the configured server secret values. The [review record](review-record.json) preserves the targeted findings and dispositions.

The invite regression was reproduced before the fix: one invitee received both invitation rows. After the row-level predicate fix, the same test passed. The ledger commit tests initially failed because a trigger CASE accessed a field absent on one record type; IF branching fixed it. Translation checker regressions cover namespaces, rich/markup/raw methods, locale-only options and raw objects.

## Remaining W0 work, before freeze

1. T04/T24: real tokens/component kit, Figtree glyph proof, signature components, app shell, five direction-E screens and accessibility/visual review. User Design Gate sign-off remains open.
2. T07: all client-input Zod schemas, fixtures and complete domain error mappings. Shared crypto/masking helpers and typed cross-lane service interfaces still need completion.
3. T08–T11: line-by-line PRD schema audit, JSON tier validation, remaining requested indexes/constraints, all table/column policies and storage buckets/policies. Add full matrix allow/deny, concurrency, handle/portfolio/config tests. Current metadata manifest is a regression inventory, not independent proof that every PRD constraint was implemented.
4. T12: full subcategory taxonomy (including restricted statutory audit), template copy, templates and persona/demo seeds. Current seed is foundation-only.
5. T13: Supabase SSR/browser/admin clients, session refresh/auth loader, production action wiring, actual rate-limit wrapper and successful transactional action tests.
6. T14/T15/T22: scheduler claim/retry/recovery mechanics, noop task, notification/outbox interfaces and console adapters, pruning and cron-age health. Cron routes explicitly return 501 after authentication until implemented.
7. T16: Sentry integration with the same PII filter; wider provider redaction fixtures. Existing logger tests cover the specified key-drop, ID and phone cases.
8. T17/T21: phone test OTP config, SMS hook/Google setup, persona/browser auth fixtures, provider simulator/admin tooling and meaningful mock behavior. Existing mock factories fail closed.
9. T18/T19/T20: hosted CI confirmation, staging Supabase/Vercel setup, Accra region latency evidence, preview integration, build-secret audit, cron/keepalive evidence and cost guardrails. No paid service is enabled. Repository was explicitly authorized; no staging project has been created.
10. T23: resolve the P0 “all tasks”/T24-parallel gate wording against the driver, audit every contract, obtain required evidence and only then tag `shared@1.0` and launch W1. The gate has not been relaxed.

## Engineering decisions and handoff

- The driver §3.5 remains authoritative for service signatures; briefs use `startFunding(userId, milestoneId)`, `enqueueTask(tx, type, refId, runAt, seq?)` and `registerTaskHandler`.
- PRD03's trigger-maintained search takes precedence over the older generated-tsvector example in P0.
- Twenty-seven catalogue leaf/namespace collisions were normalized; leaves now end in `.label`, except the credentials introduction is `credentials.description` because `credentials.body.label` already existed. Copy wording was preserved.
- Referenced enum definitions omitted from PRD03 §6 were supplied from the relevant table descriptions. `template_kind` and the P0-required `noop` task value were added. These remain reviewable before freeze.
- Public views intentionally use a narrow owner-executed security-barrier projection to meet the matrix's private base-table access rule. No contact, application or KYC columns are projected. The wallet view stays service-only, as permitted by PRD03.
- L-PAY must implement and test at-most-once journal application. Balance triggers and a unique parent idempotency key do not by themselves stop trusted server code from appending a second balanced posting set to an old transaction. No current payment writer exists; this is recorded as deferred lane hardening, not a verified payment replay.
- This host permits three lane agents alongside the Lead. Initial W1 batch is PAY/AUTH/KYC; MSG/ADM-A follows when slots free. No unattended automation is active.
