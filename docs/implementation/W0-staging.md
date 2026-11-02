# W0 staging — 2026-11-02

The user approved LynxSphynx Co., completed GitHub installation access, and explicitly approved the staging runtime login. Contracts Freeze and the Design Gate remain open; W1 has not launched.

## Resources and access

- Private repository: [rofyray/gig-wura](https://github.com/rofyray/gig-wura). Vercel's project API confirms this Git connection and `main` as the production branch.
- [Supabase staging](https://supabase.com/dashboard/project/kunwxqrwrqihwzzhxwtq): `gigwura-staging`, Free plan, London (`eu-west-2`). Eleven migrations, 49 public tables with RLS, three categories, 26 subcategories, 104 templates and seven Storage buckets are installed. Hosted staging has no demo accounts.
- [Vercel project](https://vercel.com/lynxsphynxco/gigwura): Hobby, Node 24, `apps/web`, London functions (`lhr1`). London is provisional: D-016 still needs Accra-origin comparative measurements.
- Only **Preview** has staging credentials. Automatic approval review rejected adding them to Production because that scope was not explicitly authorized; setup continued with Preview only. Production remains unconfigured.
- The dedicated `gigwura_runtime` login is not a superuser and cannot create roles/databases or replicate. It may explicitly become `service_role`; its default role setting makes trusted server connections use that role's intended RLS bypass. Membership cannot be inherited or administered. No postgres administrator password was shared.
- Password provisioning is separate from migration history. The random password, service-role key, cron secret and hash pepper are in ignored private configuration and Vercel Preview Secrets. Public configuration and the official Supabase CA are Config variables. Mock KYC, console SMS/email and sandbox settings remain enabled.

## Verification

- Actual transaction-pooler connections on port 6543, both fresh and reused, returned `session_user=gigwura_runtime` and `current_user=service_role` and read the task table successfully.
- TLS validates the official Supabase CA with `rejectUnauthorized: true`. The database factory refuses a Supabase pooler URL without `DATABASE_CA_CERT`; prepared statements remain disabled for transaction pooling.
- `pnpm verify` passed: typecheck, lint, copy, build, bundle secret scan, **699 unit tests, 41 RLS tests and 25 database tests**. New regressions cover missing TLS CA, role privileges/membership and anonymous denial of all three auth predicates while signed-in callers retain access. `pnpm db:check` passed.
- The pre-freeze ninth migration was made additive before its first staging application. The local database was reset to replay it. Original broad checks and the single-column queue index remain, with stronger named checks and the composite index added. Drizzle declarations and snapshot match. Any independently created database that applied the earlier ninth migration needs separate catalog reconciliation; an edited migration is not automatically replayed.
- Independent database review found no blocking defect and requested explicit role membership options and real pooler checks; both were completed.
- Automatic Git previews are working through [draft PR #1](https://github.com/rofyray/gig-wura/pull/1). The corrected code deployment is [3fb1fbd](https://gigwura-qhr35k053-lynxsphynxco.vercel.app); its [branch alias](https://gigwura-git-codex-w0-staging-lynxsphynxco.vercel.app) follows subsequent pushes. Root returned 200, development gallery 404 and database health 200 (102 ms initial connection, 3 ms warm query). These are Vercel-to-database measurements, not Accra latency evidence.
- An unauthenticated sweeper request returned 401. Authorized calls returned 200, processed due maintenance tasks, and immediately repeated calls processed zero. Health reported a heartbeat two seconds old. This proves manual invocation, not a recurring schedule.
- Nine browser smoke cases passed against the first Git preview (small Android, Pixel 7 and desktop), including throttled-network rendering, overflow, CSP and offline fallback. Short-lived same-project OIDC access was used; traces/screenshots/videos were disabled. On the corrected deployment, public HTML and eight linked JS/CSS assets contained none of the actual staging server credentials.
- The Git build exposed undeclared Turbo environment inputs. The build now hashes declared environment values and package `.env*` files, and its warning is gone. London is also versioned in `apps/web/vercel.json`. This follows [Turbo's strict environment and cache guidance](https://turborepo.dev/docs/crafting-your-repository/using-environment-variables).
- Vercel CLI 65.9 unexpectedly interpreted `env run -- node <script>` as a single-file deployment. The accidentally created `gigwura-hosted-bundle` project was immediately deleted; the linked GigWura project was unchanged. Using the absolute local Node executable ran the intended read-only check successfully. The script contained no secret values.

## Advisory dispositions and open gates

The hosted advisor no longer reports anonymous access to `is_suspended`. Remaining notices require the full freeze audit; this is not a clean-security certification:

- [Two owner-executed public views](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view): intentional narrow, security-barrier projections with tested column privacy. Keep reviewing their projection and visibility predicates.
- [Fifteen RLS tables without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy): intentional server-only tables, denied to application clients.
- [Two extensions in public](https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public): `citext` and `pg_trgm`; schema relocation remains an audit item.
- [Authenticated execution of `is_suspended`](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable): intentional guarded policy predicate; cross-user privacy remains covered by RLS tests.

Recurring cron/keepalive, 24-hour observations, Accra latency, full schema/RLS audit, remaining shared contracts and user Design Gate acceptance are still open. `pg_cron` and `pg_net` are available but not enabled yet; Vault 0.3.1 is installed. Reconciliation remains an explicit unimplemented endpoint and is not scheduled. T18 is in progress, not accepted; W0 remains 8/24 accepted.
