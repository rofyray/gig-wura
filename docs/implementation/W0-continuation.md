# W0 continuation — 2026-11-02

The Lead integrated the queue/outbox, authenticated server plumbing, Storage boundaries, local data/tooling and direction-E UI foundation. **Contracts Freeze and the Design Gate remain open; W1 has not launched.** This supersedes the outstanding-work list in the historical [first checkpoint](W0-checkpoint.md).

## Implemented

- Shared strict input schemas for profiles, services, jobs, proposals, contract terms, delivery, reviews, reports, concierge and payout methods. Server-owned input fields are rejected. `serviceTiersForStorage` validates and maps camelCase input to PRD03's snake_case tier JSON. SQL checks cover tier shape, safe integer bounds, unique keys, ascending prices, delivery/revision bounds and features; a trigger maintains the browse price. Gallery bounds and the application queue index now match PRD03.
- Supabase browser/server/admin clients, validated session refresh, private/no-store responses and application action binding to account status, rate limits and transactions. Save-Data is supplied from the request header and browser connection state. This is plumbing, not completed signup or onboarding screens.
- Idempotent task enqueue/cancel, row-lock claims, transactional handlers, rollback/retry/backoff, terminal failures and completion timestamps. The sweeper enqueues heartbeat/outbox tasks every five-minute slot and pruning once per day. The authorized sweeper now executes work; reconciliation deliberately remains a 501 stub for L-PAY.
- Transactional in-app notifications and outbox, preference normalization/rechecks, console adapters, stale-send recovery and SMS cap serialization. Phone hashes use HMAC; console records redact destinations. Live adapters remain fail-closed. No external notification was sent.
- Seven Storage buckets with owner/participant policies, immutable private evidence and size/MIME boundaries. Portfolio allows images through 2 MiB and PDFs through 5 MiB. Final measured-size enforcement also covers privileged uploads.
- Three categories, 26 subcategories (statutory audit restricted to ICAG practising), 104 starter templates and six local demo personas with three services. The 234 added taxonomy/template catalogue entries are explicitly draft product copy for review; the full catalogue contains 1,487 keys. `pnpm seed:demo` uses stable IDs, checks ownership markers, rejects remote destinations and redirects, and is idempotent.
- [Local admin, signed webhook and disposable authenticated browser helpers](W0-tooling.md). Authenticated suites disable trace/video/screenshot capture before creating sessions and clean up accounts after failures. The CI bundle scan checks configured server credential values without printing them.
- [UI foundation](W0-ui.md): tokens, cedi fallback font, accessible primitive kit, signature components, shell, toast queue and status animation. `/dev/ui` and five reference screens exist only in development. Static fixture interactions are working; backend feature flows and user Design Gate signoff remain outstanding.

## Verification

| Check | Result | Scope |
|---|---|---|
| Clean local reset | Nine migrations and complete SQL seed applied | Only GigWura local stack on 563xx ports |
| `pnpm verify` | Passed typecheck, lint, copy, build and bundle audit; 698 unit, 40 RLS, 24 database tests | Full run followed by targeted checks after the scaled-numeric cast correction |
| Authorized local cron | Sweeper 200: 3 tasks, repeat 200: 0 tasks; health 200 with fresh heartbeat | No hosted schedule claimed |
| Money/fee coverage | 100% statements, branches, functions and lines | Does not imply coverage of all domain services |
| `pnpm e2e` | 39 passed across small Android, Pixel 7 and desktop | 48 development-only checks intentionally skipped |
| `pnpm e2e:ui` | 16 passed at 360px and 1280px | One production-only boundary check skipped |
| Independent review | Queue/outbox/input/Storage review and separate CI-tooling review completed | Targeted review, not complete schema/security certification |
| Additional schema parity review | Tier validation, derived price, gallery bound and application index gaps corrected | Separate validator confirmed 21 malformed/NULL cases return false, scaled integral prices and maximum safe amounts work |

The final tier migration was independently validated at SHA-256 `910c4e36d86016abaeb581105028d075d3ba527b41cbe406439f0593e5a6ad77`. The validator found no unresolved defects. Its runtime probes rolled back.

The [continuation review record](review-continuation.json) records five corrected findings. CI-tooling review at `cb73915` found no confirmed defects and independently ran 29 unit and three real authenticated fixture checks. The UI helper inspected all ten rendered screen/width combinations; the Lead also inspected landing and Workroom evidence. User signoff is not implied by automated accessibility results.

Storage regression detail: the installed local Storage server performs the upload preflight outside its upload cleanup path. Rejecting an oversized portfolio image using preflight `contentLength` left subsequent uploads hanging in a reproduction. The final fix defers the per-MIME limit to measured `metadata.size` with a database trigger, while the bucket enforces its overall ceiling. The oversized image is rejected and the next upload completes. An independent causal probe verified this. The final-size trigger currently surfaces a generic Storage 500/DB 22003 response for this violation; future upload UI must validate size before sending. The configured limits follow the [Storage access-control model](https://supabase.com/docs/guides/storage/security/access-control); the installed implementation, not unpinned upstream source, was used to confirm cleanup behavior.

Session validation and cookie refresh follow the [Supabase SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs) and its [caching guidance](https://supabase.com/docs/guides/auth/server-side/advanced-guide).

Hosted [Verify](https://github.com/rofyray/gig-wura/actions/runs/41415286154) and [E2E](https://github.com/rofyray/gig-wura/actions/runs/41415286116) both passed on `ac18a2f`. The Lead closed P0 T01/T03/T05/T06/T14/T15/T21/T22 (8/24). UI/design acceptance, complete seed-copy review and the remaining foundation tasks stay open.

Vercel's first CLI upload was automatically assigned a production target despite omitting `--prod`; it failed during dependency installation and did not become a working release. Its build exposed `lefthook install` assuming Git metadata exists in an archive. The prepare hook now runs only for local Git checkouts; subsequent attempts explicitly select the preview environment.

The protected [foundation preview](https://gigwura-ftquplfzm-lynxsphynxco.vercel.app) is ready on `49a30af`: authenticated HTTP checks returned `/` 200, `/dev/ui` 404 and `/api/health` 503 with `status: unconfigured`, as expected without a staging database. It is an archive upload, not an automatic Git preview. Vercel CLI created its project-scoped verification bypass credential automatically; it remains in ignored local tooling state and was not committed or printed. GitHub’s installation page requires the user’s passkey re-authentication before the Vercel app can be granted access to this one repository. The page is left open for handoff; no other repository permissions were changed.

## Contract decisions and remaining freeze work

- Driver §3.5 signatures take precedence over older P0 examples: `enqueueTask(tx, type, refId, runAt, seq?)` and `registerTaskHandler`. Handlers receive the claim transaction; passing it into the outbox avoids nested pool exhaustion. The lock remains held through completion, so a process crash rolls back the claim. Live provider handlers still need idempotency and bounded request timeouts.
- SMS follows architecture §7's three money-event allowlist. Dispute SMS uses the canonical `params.state === 'decided'`. The broader P5 `payout_failed` example needs an explicit product decision before live messaging expands the allowlist.
- T24 is allowed to proceed alongside W0/W1, but its user Design Gate is separate from backend Contracts Freeze. Neither gate is being declared complete in this slice. P0's phase-close wording remains stricter than the backend gate; the Lead will record an explicit task-by-task freeze decision before dispatch, rather than silently relaxing it.
- Finish the full PRD schema/constraint and table/column RLS matrix audit, including all allow/deny cases and handle/portfolio/config-history trigger regressions. The metadata manifest proves only declared inventory parity.
- Complete shared error/service contracts, crypto/masking utilities and Sentry redaction integration; verify transactional action behavior beyond the current wrapper fixtures.
- Complete local phone test OTP/hook and Google configuration where credentials permit, image compression/upload helpers, PWA installability/offline caching and performance budgets. Provider implementations belong to W1.
- Provision staging after the pending Supabase organization selection, configure Vercel/preview secrets, record Accra-origin latency evidence for D-016, and verify cron/keepalive and cost controls. The Hobby Vercel project `gigwura` now exists with Node 24 and `apps/web` as its root. The connector denied creation, so the mapped CLI fallback was used with the same verified team. Git linking failed because the integration could not access the private repository. No staging database, paid plan or live provider is enabled.
- Obtain required acceptance evidence, tag `shared@1.0` only after the backend freeze audit, then launch the prepared PAY/AUTH/KYC batch followed by MSG/ADM-A as slots free.

Local review: `pnpm dev` serves [the gallery](http://127.0.0.1:3000/dev/ui) and five screens; it was left running at handoff. This local URL is not the hosted preview.

Final hosted verification on `49a30af`: [Verify](https://github.com/rofyray/gig-wura/actions/runs/41416024540) and [E2E](https://github.com/rofyray/gig-wura/actions/runs/41416024620) both passed, including the development UI step.
