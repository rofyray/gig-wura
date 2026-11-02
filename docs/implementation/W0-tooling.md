# W0 developer and E2E tooling

Implemented for V1-P0-T21. These helpers only target loopback HTTP services. They reject hosted URLs, embedded URL credentials and redirects before privileged traffic can leave the local stack. They never print credentials, session state or upstream response bodies.

## Local admin access

Start the local Supabase stack, run `pnpm env:local`, and create an ordinary local account. Then run:

```sh
pnpm create-admin --email existing@example.test --scopes support,finance,moderation
```

`super` is also an allowed scope. The command searches all admin-API user pages for the existing account, reloads its metadata, and writes `role: admin` and the requested `admin_scopes` in **app_metadata**. It preserves unrelated app metadata and user metadata. It does not create an account, send an invitation or put authorization fields in user metadata. Sign in again after changing claims. This is a local bootstrap helper, not the future audited production admin workflow.

## Signed local Paystack events

Set `PAYSTACK_SECRET_KEY` in the local process to an explicit `sk_test_…` secret matching the local handler. The simulator refuses missing, public or live keys. For example:

```sh
pnpm webhook:sim charge.success --ref gw-ms-local-1 --amount 152925 --dup
pnpm webhook:sim transfer.failed --ref gw-po-local-1 --status failed
```

`--url` defaults to `http://127.0.0.1:3000/api/webhooks/paystack` and accepts only that path on a loopback HTTP origin. Amounts are positive safe integer pesewas, currency is GHS and payload domain is `test`. Supported events are `charge.success`, `transfer.success`, `transfer.failed`, `transfer.reversed`, `refund.processed` and `refund.failed`. Optional `--status` must agree with the selected event.

`--dup` sends exactly the same serialized bytes and HMAC-SHA512 signature twice. `--bad-signature` deliberately sends an invalid signature; a correctly rejecting handler makes the command exit nonzero. The simulator never calls a Paystack API. It is a webhook transport scaffold; provider-accurate scenario completion remains L-PAY's W1 work.

## Disposable authenticated E2E fixtures

Import `test` and `expect` from `e2e/fixtures/auth.ts`, then disable credential-bearing artifacts at suite scope:

```ts
import { test, expect } from './fixtures/auth';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('my journey', async ({ asUser, db, page }) => {
  const actor = await asUser('adjoa');
  const result = await db.from('users').select('id').eq('id', actor.id);
  expect(result.data).toEqual([{ id: actor.id }]);
  await page.goto('/');
});
```

`asUser(persona)` creates a unique confirmed account, minimal mode/profile data and SSR-compatible Supabase session cookies in the current browser context. Available personas are `adjoa`, `kojo`, `efua`, `yaw`, `akosua`, `ama-new`, `ops` and `super`. Admin fixture scopes exist only in app metadata. The full marketplace dataset, portfolios, services, contracts and payment fixtures are deliberately separate from these identity defaults.

The `db` fixture is a typed service-role client confined to local Supabase and intended for assertions/setup on test-owned rows. `asUser` registers each created account before subsequent setup can fail. Teardown revokes its sessions, deletes its minimal profiles/auth user and clears its browser auth cookies even after a test-body failure. Tests that add foreign-key children must remove those children before account teardown. Cleanup errors fail the test; there is no database reset.

Credentials remain in memory. The fixture refuses session creation when trace/video/screenshots are enabled. Do not call `storageState({ path })` or attach cookie/session values in authenticated suites. No saved auth-state file is needed.

## Verification evidence

- `vitest run --project unit scripts/create-admin.test.ts scripts/webhook-simulator.test.ts`: 29 checks passed, including remote/live-key rejection before network calls, metadata preservation, pagination, byte-identical replay and HMAC validation.
- Strict TypeScript and targeted ESLint passed.
- `e2e/fixtures/auth.spec.ts` on `android-small`, against the existing local Supabase on port 56321: three checks passed. These exercise real SSR cookie authentication and RLS, the create-admin CLI against a disposable account, and cleanup after an intentional failure.
- The first CLI integration run failed because Node inherited conflicting `FORCE_COLOR`/`NO_COLOR` flags. The child now removes `FORCE_COLOR`; the strict empty-stderr assertion remains and the rerun passed.

Local invocation for the fixture spec (with an existing app or a fixture-only base URL):

```sh
E2E_BASE_URL=http://127.0.0.1:3000 node --env-file=.env.local node_modules/@playwright/test/cli.js test e2e/fixtures/auth.spec.ts --project android-small --workers=1
```

The fixture-only checks do not require rendered account screens. They do require local Supabase and installed Chromium. This evidence does not close P0 or claim W1 provider journeys are implemented.
