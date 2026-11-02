# Foundation E2E checks

Run `pnpm build`, then `pnpm e2e`. Playwright starts the production web build at `http://127.0.0.1:3000` and shuts it down afterwards. Set `E2E_BASE_URL` to use an already-running app. Keep `CRON_SECRET` configured in the app process; the auth specs exercise missing and incorrect credentials only.

The current suite checks the foundation page, CSP headers, 360 px overflow, the reachable offline fallback, and cron route authorization. It does not assert offline service-worker caching, PWA installability, successful queue dispatch, or a healthy database. Those require the matching implementation and acceptance specs.

`android-small` runs on each PR. Nightly and manually dispatched CI runs include Pixel 7 and desktop Chrome. Tests tagged `@slow-network` use the latency, bandwidth and CPU settings from PRD 08. Retries are disabled so a flaky failure remains visible. Traces, screenshots and video are retained on failure.

The Paystack and Smile ID HTTP mock factories deliberately return 501 until their W1 owner implements scenarios. They are not started or used by foundation smoke. Payment/KYC journeys remain for their W1 owners; no journey is currently claimed complete. Disposable persona authentication and typed service-role assertion fixtures are available in `fixtures/auth.ts`; see [W0 tooling](../docs/implementation/W0-tooling.md). Authenticated suites must disable traces, screenshots and video and must not save storage-state files.
