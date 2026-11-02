# V1-P2 · Identity Verification and Credentials

> **Version:** V1 · **Phase:** P2 · **Waves:** W1 (backend, L-KYC) and W2 (UI, L-ONB)
> **Status:** ⬜ Not started
> Back to [00-DRIVER.md](../00-DRIVER.md) · Domain: [05-identity-verification.md](../05-identity-verification.md) · Data: [03 §2.2](../03-data-model.md#22-verification) · Copy: [07 §KYC](../07-copy-deck.md)

---

## 1. Goal

Freelancers verify their Ghana Card with a biometric check: the card PIN plus a selfie with liveness, matched against the NIA record through Smile ID. **No card image is ever stored.** Accountants can add ICAG, ACCA, CIMA, CITG or CIMG credentials, which an admin verifies and which then appear as badges. Restricted subcategories, such as statutory audit, are open only to holders of the right badge.

**Feature IDs in scope:**
- **VER-01:** Ghana Card biometric verification.
- **VER-02:** Verified badge.
- **VER-04:** credential badges (ICAG and ACCA in V1, plus CIMA, CITG and CIMG because the same flow covers them).
- **VER-05:** restricted categories.

**Out of scope:**
- Client Ghana Card verification (VER-03, ID part, V1.5).
- Registered Business badge (VER-06, V1.5).
- Digital certification badges (VER-07, V1.5).
- Skills tests (VER-10, V2).
- Elite tier (VER-11, V2).
- The admin review UI, which is built in P7 against this phase's services.

## 2. Dependencies, gates, lanes

| Lane | Wave | Starts after | Owned directories |
|---|---|---|---|
| **L-KYC** (backend) | W1 | Contracts Freeze | `packages/server/src/kyc/**`, `apps/web/src/server/kyc/**`, `apps/web/src/app/api/webhooks/smileid/**`, `e2e/mocks/smileid.ts` |
| **L-ONB** (UI) | W2 | **⏳ Design Gate** + L-KYC backend tasks ticked | verification screens under `apps/web/src/app/(app)/onboarding/verify/**` and the credentials section under `apps/web/src/app/(app)/profile/**` |

**External input:** a Smile ID portal account with sandbox keys and **Ghana enabled** (00 §10). Until it arrives, L-KYC builds and tests against the `mock` driver. T03 is the only task that needs the real sandbox.

## 3. Tasks

### 3.1 L-KYC (backend, W1)

- [ ] **V1-P2-T01 · KycProvider adapter and registry** · lane: L-KYC · features: VER-01
  - **Do:**
    - Implement the interface in [05 §4](../05-identity-verification.md#4-adapter-interface) under `packages/server/src/kyc/types.ts`.
    - Add `getKycProvider()`, which selects a driver from `KYC_PROVIDER`.
    - Add `normaliseGhanaCard(input)`. It uppercases the value, inserts hyphens and validates `^GHA-\d{9}-\d$`.
    - Add the helpers `maskGhanaCard`, which gives `GHA-*******12-3`, and `hashGhanaCard`, which is HMAC-SHA256 with `HASH_PEPPER` over the normalised value without hyphens.
  - **Accept:**
    - Invalid formats are rejected with `errors.kyc.invalidCardNumber`.
    - The mask exposes only the last 3 characters.
    - The hash is deterministic.
  - **Test:** `packages/server/src/kyc/ghanaCard.test.ts`.
  - **Refs:** 05 §2.

- [ ] **V1-P2-T02 · Mock driver** · lane: L-KYC · features: VER-01
  - **Do:**
    - `createSession` returns `{ token: 'mock_<verificationId>', sdk: 'mock' }`.
    - The route `POST /api/dev/kyc-mock-complete` works only when `KYC_PROVIDER=mock`. After 2 s it sends a signed fake webhook to `/api/webhooks/smileid` with `x-mock-signature`. The outcome is chosen by the last digit of the ID number, using the table in [05 §4.2](../05-identity-verification.md#42-mock-driver-local-and-ci).
    - `e2e/mocks/smileid.ts` provides the HTTP mock for the token endpoint, for driver unit tests.
  - **Accept:**
    - All 8 outcomes can be reproduced from the UI.
    - The dev route returns 404 in production builds.
  - **Test:** `packages/server/src/kyc/mockDriver.test.ts`.
  - **Refs:** 05 §4.2.

- [ ] **V1-P2-T03 · Smile ID driver: session token** · lane: L-KYC · features: VER-01
  - **Do:**
    - `createSession` calls `POST {base}/v3/token` with the multipart fields in [05 §4.1](../05-identity-verification.md#41-smile-id-implementation-notes). Include the consent object and `partner_params.job_ref = verificationId`.
    - Confirm the nested JSON encoding with a sandbox call, and record the working request shape in 05 §4.1. This removes the [U] there.
    - Handle `402` (alert admin, return `errors.kyc.providerDown`), `422` and `429`.
  - **Accept:**
    - A sandbox call with the test identity "Amina Fatou Clearwater" returns a token.
    - Errors map to copy keys.
  - **Test:** `packages/server/src/kyc/smileid.session.test.ts` (mocked HTTP), plus a manual sandbox run logged in the progress log.
  - **Refs:** §4.1 below.

- [ ] **V1-P2-T04 · Start-verification server action** · lane: L-KYC · features: VER-01
  - **Do:** `startVerification({ idNumber, givenNames, lastName, consent: true })` does the following:
    1. Requires the freelancer mode.
    2. Rate-limits to 3 sessions per hour.
    3. Checks attempts: if 3 or more `failed` rows exist in the last 24 hours, it returns `KYC_ATTEMPTS_EXCEEDED` and sets `manual_review`.
    4. Inserts `kyc_verifications` with status `initiated`, `attempt = n`, `consent_at = now()`, the masked ID and the hash.
    5. Calls `provider.createSession`.
    6. Returns `{ verificationId, token, sdk }`.
    - **The full ID number is never persisted or logged.**
    - Also add `markSubmitted(verificationId, providerJobId)`, which moves the status to `pending`, and schedules `kyc_retry_poll` at +10 minutes.
  - **Accept:**
    - Rows contain no full ID number. A test greps the row for the pattern.
    - The 4th attempt in 24 hours is blocked.
    - Consent is required.
  - **Test:** `packages/server/src/kyc/startVerification.test.ts`.
  - **Refs:** 03 §3.13.
  - **Note:** `kyc_retry_poll` and `expire_credentials` must be added to the `task_type` enum. Request the migration from the Lead.

- [ ] **V1-P2-T05 · Webhook route, signature check and image stripping** · lane: L-KYC · features: VER-01
  - **Do:** `POST /api/webhooks/smileid`
    1. Read the raw body.
    2. Verify the `Response-Signature` header from `Response-Timestamp`, the partner ID and the string `"sid_request"`. Reject timestamps older than 5 minutes. In mock mode, verify `x-mock-signature` with the dev secret.
    3. Deduplicate in `webhook_events` (`provider='smileid'`, `dedupe_key = job_id:result_code`).
    4. **Delete** `id_fields.photo_url`, `id_fields.document_link`, `image_links` and every key matching the redaction regex before anything is logged.
    5. Call `driver.parseWebhook`, which produces a `KycResult`.
    6. Call `applyKycResult`.
    7. Return 200 on success. Return 500 on a processing failure, so the provider retries.
  - **Accept:**
    - A bad signature returns 401 and records a `webhook_signature_failed` safety event.
    - A replayed webhook makes no change.
    - Logs and Sentry contain no image URLs. The test inspects the captured log output.
  - **Test:** `packages/server/src/kyc/webhook.test.ts`, `apps/web/src/app/api/webhooks/smileid/route.test.ts`.
  - **Refs:** 05 §2, §4.2 below.

- [ ] **V1-P2-T06 · Result mapping, name match and duplicate detection** · lane: L-KYC · features: VER-01, VER-02
  - **Do:** `applyKycResult(result)` runs in one transaction:
    1. Map the result to a status using [05 §3.2](../05-identity-verification.md#32-result-mapping).
    2. Compute `nameMatch(verifiedName, profileName)`, with normalised token sets.
    3. If the result is `verified`, check the unique `id_number_hash` among verified rows. A duplicate becomes `manual_review` and records a `duplicate_id` safety event.
    4. Update `kyc_verifications`: status, checks, `verified_name`, `result_code`, `completed_at`.
    5. Mirror the status to `freelancer_profiles.kyc_status` and `kyc_verified_at`.
    6. If the result is verified and the application is already approved, grant the `verified_id` badge. If the application is `submitted`, raise its priority in the queue.
    7. Notify `verification_result`.
    - "Unusable image" results don't count as an attempt.
  - **Accept:** each of the 9 sandbox scenarios and the 8 mock outcomes leads to the expected status, checks, notification and badge state.
  - **Test:** `packages/server/src/kyc/applyResult.test.ts` (a table-driven test over the scenarios), `packages/server/src/kyc/nameMatch.test.ts`.
  - **Refs:** 05 §3.2.

- [ ] **V1-P2-T07 · Late webhook poll task** · lane: L-KYC · features: VER-01
  - **Do:**
    - Register the `kyc_retry_poll` task. If the verification is still `pending`, it calls `driver.fetchResult(jobId)` (Smile ID job status endpoint; the mock driver re-sends).
    - It applies the result if one is available. Otherwise it reschedules at +30 minutes, then +2 hours. After 24 hours it moves the verification to `manual_review` and notifies the user.
  - **Accept:** a pending verification with no webhook resolves through polling in tests.
  - **Test:** `packages/server/src/kyc/retryPoll.test.ts`.
  - **Refs:** 05 §3.2 (provider down).

- [ ] **V1-P2-T08 · KYC guard for applications** · lane: L-KYC · features: VER-01, ACC-06
  - **Do:**
    - Implement the `kycGuard(userId)` hook used by P1 T07. It returns `true` when `flags.kyc_required_for_approval` is off. Otherwise it returns `true` only if `kyc_status ∈ {pending, verified, manual_review}`.
    - Add `assertVerifiedForPayout(userId)`, which P3 uses. It requires `kyc_status='verified'`.
  - **Accept:**
    - Submitting with `none` or `failed` returns `errors.application.verifyFirst`.
    - Payouts for unverified users are held. The P3 test uses this helper.
  - **Test:** `packages/server/src/kyc/guards.test.ts`.
  - **Refs:** 03 §3.1.

- [ ] **V1-P2-T09 · Admin KYC services (UI in P7)** · lane: L-KYC · features: VER-01
  - **Do:**
    - `listManualReviews()` returns safe fields only: masked ID, verified name, profile name, checks, attempts.
    - `decideManualReview(verificationId, decision, note)` approves or fails the verification.
    - `resetAttempts(userId)` clears the attempt limit.
    - Every action requires `has_admin_scope('moderation')` and writes `audit_logs`.
  - **Accept:**
    - A non-admin is rejected.
    - The decision updates the profile mirror and notifies the user.
  - **Test:** `packages/server/src/kyc/admin.test.ts`.
  - **Refs:** P7 verification queue.

- [ ] **V1-P2-T10 · Credential submission and review services** · lane: L-KYC · features: VER-04
  - **Do:**
    - `submitCredential({ body, memberNumber, claimsPractisingLicence, evidencePath? })` inserts a row under RLS with `status='submitted'`. Evidence is uploaded with a signed URL to `credentials/{uid}/…` (PDF or image, 5 MB or less). The UI copy explains that this is a professional certificate, not a Ghana Card.
    - Admin services: `verifyCredential(id, expiresAt)` and `rejectCredential(id, note)`. On verification, grant the badge: `icag_member`, plus `icag_practising` if `claims_practising_licence` is set and confirmed, or `acca`, `cima`, `citg` or `cimg`. Write `audit_logs` and send a notification.
    - The daily `expire_credentials` task warns 30 days before expiry, then marks the credential `expired` and removes the badge.
  - **Accept:**
    - A client cannot set `status`; the RLS test covers this.
    - Badges appear in `freelancer_profiles.badges` and in the snapshots.
    - Expiry removes the badge.
  - **Test:** `packages/server/src/kyc/credentials.test.ts`, `supabase/tests/rls/credentials.test.ts`.
  - **Refs:** 05 §5.

- [ ] **V1-P2-T11 · Restricted subcategory enforcement helper** · lane: L-KYC · features: VER-05
  - **Do:**
    - `assertEligibleForSubcategory(userId, subcategoryId)` reads `subcategories.restricted_to` and checks the user's badges. If the badge is missing, it throws `DomainError('SUBCATEGORY_RESTRICTED', { badge })`.
    - Export it for P4: service publish, proposal submit and job-to-freelancer invite.
  - **Accept:** a freelancer without `icag_practising` cannot publish a statutory-audit service or propose on a statutory-audit job.
  - **Test:** `packages/server/src/kyc/restricted.test.ts`.
  - **Refs:** 03 §2.3.

### 3.2 L-ONB (UI, W2 ⏳ Design Gate)

- [ ] **V1-P2-T12 · Verification flow screens** · lane: L-ONB · features: VER-01 · ⏳ Design Gate
  - **Do:** route `/onboarding/verify`, with the steps from [05 §3.1](../05-identity-verification.md#31-screens-designs-come-at-the-design-gate-copy-is-in-07-kyc):
    1. Why we verify.
    2. Consent: a checkbox, plus a privacy link.
    3. Card details: masked input `GHA-XXXXXXXXX-X`, and the names pre-filled from the profile.
    4. Selfie: the SDK in a full-screen sheet.
    5. Checking: subscribes to the user's own `notifications` through Realtime, falls back to polling `getMyKycStatus()` every 10 s, and can be left; the user is notified when it finishes.
    6. Result: verified, failed with the reason and a retry, or manual review.
    - Linked from the freelancer wizard step 8 and from the dashboard banner "Verify your Ghana Card".
  - **Accept:**
    - All copy comes from `kyc.*`.
    - The flow works at 360 px.
    - The camera permission-denied state shows help.
    - Failed attempts show how many tries are left.
  - **Test:** `e2e/kyc-flow.spec.ts` (mock driver, outcomes 0, 1, 3 and 7).
  - **Refs:** 07 §KYC.

- [ ] **V1-P2-T13 · Dynamic Smile ID SDK loader** · lane: L-ONB · features: VER-01 · ⏳ Design Gate
  - **Do:**
    - Write the `useSmileIdSdk()` hook. It injects `https://cdn.usesmileid.com/inline/v12/js/script.min.js` only on the selfie step, with `integrity` if Smile ID publishes an SRI hash, then calls `window.SmileIdentity({...})` with the token.
    - `onSuccess` calls `markSubmitted(verificationId, job_id)`. `onClose` returns the user to the details step. `onError` shows `kyc.result.providerDown`.
    - In mock mode, render the "Simulate capture" component instead.
    - Add the CSP allow-list entries.
    - Record the final config keys in 05 §4.1.
  - **Accept:**
    - The SDK script is absent from all other routes; the bundle check confirms this.
    - The sandbox flow completes on a real Android phone.
  - **Test:** `e2e/kyc-sdk-loader.spec.ts` (asserts no script tag on other routes), plus a manual device run logged in the progress log.
  - **Refs:** §4.3 below.

- [ ] **V1-P2-T14 · Credentials section and badges display** · lane: L-ONB · features: VER-04 · ⏳ Design Gate
  - **Do:**
    - In `/profile/edit`, a "Professional credentials" panel: add a credential (body, member number, practising licence checkbox for ICAG, optional certificate upload) and see its status (submitted, verified, rejected with a note, expired).
    - A `Badge` component shows verified badges on the public profile and in listing cards (from the snapshot), with tooltips explaining what was checked (copy `badges.*.explain`).
  - **Accept:** the statuses render from fixtures, and badges appear after an admin service call verifies the credential.
  - **Test:** `e2e/credentials.spec.ts`.
  - **Refs:** 07 §badges.

- [ ] **V1-P2-T15 · J1 end to end with KYC** · lane: L-ONB · features: VER-01, ACC-06
  - **Do:** extend `e2e/j1-freelancer-onboarding.spec.ts` with `kyc_required_for_approval=true`:
    1. Sign up.
    2. Complete the profile.
    3. Verify with mock outcome 0.
    4. Submit.
    5. An admin approves through the service-role fixture.
    6. The public profile shows the Verified badge.
    - Add a negative path: outcome 3 (spoof) leads to a failed state, an attempts counter, and a block on submit.
  - **Accept:** the spec passes in CI on `mobile-chrome`.
  - **Test:** `e2e/j1-freelancer-onboarding.spec.ts`.
  - **Refs:** 01 J1.

## 4. Reference snippets

### 4.1 Smile ID token request (verify the encoding in T03)
```ts
// packages/server/src/kyc/smileid.ts (sketch)
const BASE = env.SMILEID_ENV === 'production' ? 'https://api.smileidentity.com' : 'https://testapi.smileidentity.com';

export async function mintToken(i: { verificationId: string; userId: string; idNumber: string; givenNames: string; lastName: string;
  email?: string; phoneE164?: string; consentAt: Date; callbackUrl: string }) {
  const form = new FormData();
  form.set('product', 'biometric_kyc');
  form.set('user_id', i.userId);
  form.set('partner_params', JSON.stringify({ job_ref: i.verificationId }));
  form.set('payload', JSON.stringify({
    country: 'GH', id_type: 'GHANA_CARD', id_number: i.idNumber,
    given_names: i.givenNames, last_name: i.lastName,
    ...(i.email ? { email: i.email } : { phone_number: i.phoneE164 }),
    callback_url: i.callbackUrl,
    consent: { granted: true, granted_at: i.consentAt.toISOString(), notice_language: 'EN',
               notice_privacy_policy_url: `${env.APP_BASE_URL}/legal/privacy` },
  }));
  const res = await fetch(`${BASE}/v3/token`, {
    method: 'POST',
    headers: { 'smileid-partner-id': env.SMILEID_PARTNER_ID, 'smileid-api-key': env.SMILEID_API_KEY },
    body: form, signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 402) throw new DomainError('KYC_PROVIDER_UNAVAILABLE', { reason: 'wallet' });
  if (res.status === 429) throw new DomainError('RATE_LIMITED');
  if (!res.ok) throw new DomainError('KYC_PROVIDER_UNAVAILABLE', { status: res.status });
  const { token } = (await res.json()) as { token: string };
  return token;   // JWT, valid 15 min; never logged
}
```

### 4.2 Webhook signature check and stripping
```ts
// packages/server/src/kyc/smileidWebhook.ts
import crypto from 'node:crypto';
const STRIP = ['photo_url', 'document_link', 'image_links', 'selfie_image', 'images'];

export function verifySmileSignature(h: Headers) {
  const ts = h.get('response-timestamp') ?? '';
  const sig = h.get('response-signature') ?? '';
  if (!ts || Math.abs(Date.now() - Date.parse(ts)) > 5 * 60_000) return false;
  const expected = crypto.createHmac('sha256', env.SMILEID_API_KEY)
    .update(ts + env.SMILEID_PARTNER_ID + 'sid_request').digest('base64');
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

export function stripImages<T>(obj: T): T {
  if (Array.isArray(obj)) return obj.map(stripImages) as T;
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(Object.entries(obj)
      .filter(([k]) => !STRIP.includes(k))
      .map(([k, v]) => [k, stripImages(v)])) as T;
  }
  return obj;
}
```

### 4.3 SDK loader hook
```ts
// apps/web/src/hooks/useSmileIdSdk.ts
'use client';
import { useEffect, useState } from 'react';
const SRC = 'https://cdn.usesmileid.com/inline/v12/js/script.min.js';

export function useSmileIdSdk(enabled: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    if ((window as any).SmileIdentity) return setReady(true);
    const s = document.createElement('script');
    s.src = SRC; s.async = true; s.onload = () => setReady(true);
    document.body.appendChild(s);
    return () => { s.remove(); };
  }, [enabled]);
  return ready;
}
// usage (selfie step):
// window.SmileIdentity({ token, product: 'biometric_kyc', environment: isProd ? 'live' : 'sandbox',
//   callback_url, partner_details: { name: 'GigWura', policy_url, theme_color },
//   onSuccess: ({ job_id }) => markSubmitted(verificationId, job_id), onClose, onError });
// Confirm config keys against docs.usesmileid.com (web-sdk/setup) in T13.
```

### 4.4 Name match
```ts
// packages/server/src/kyc/nameMatch.ts
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z\s]/g, ' ')
  .split(/\s+/).filter(Boolean);
export function nameMatch(authority: string, profile: string, profileSurname: string): 'exact' | 'partial' | 'none' {
  const a = new Set(norm(authority)), p = new Set(norm(profile));
  if (a.size === p.size && [...a].every((x) => p.has(x))) return 'exact';
  const overlap = [...a].filter((x) => p.has(x)).length;
  const surnameOk = norm(profileSurname).every((x) => a.has(x));
  return overlap >= 2 && surnameOk ? 'partial' : 'none';
}
```

## 5. Exit criteria
- [ ] All V1-P2 tasks are ticked under 00 §6.
- [ ] Every mock outcome and every sandbox scenario maps correctly. Each real sandbox scenario has been run at least once and logged.
- [ ] A test proves that no table, log line or Sentry event contains a full Ghana Card number or an image URL.
- [ ] Duplicate Ghana Cards across accounts go to manual review.
- [ ] Credential badges and the restricted-subcategory rule work through the services, so P4 and P7 can call them.
- [ ] `e2e/j1-freelancer-onboarding.spec.ts` passes in full, including KYC.
