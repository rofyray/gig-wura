# V1-P1 · Auth, Onboarding and Profiles

> **Version:** V1 · **Phase:** P1 · **Waves:** W1 (backend, L-AUTH) and W2 (UI, L-ONB)
> **Status:** ⬜ Not started
> Back to [00-DRIVER.md](../00-DRIVER.md) · Data: [03 §2.1](../03-data-model.md#21-identity-and-accounts) · Architecture: [02 §1.3, §6](../02-architecture.md) · Copy: [07](../07-copy-deck.md) · Tests: [08](../08-testing-qa.md)

---

## 1. Goal

People can sign up with a phone number, email or Google account, choose to hire or to work (or both), and finish onboarding.

- **Clients** create a client profile and record their entity type.
- **Freelancers** build a complete profile and portfolio, then submit an application for review.
- **Approved freelancers** get a public profile page that loads fast and can be shared.

**Feature IDs in scope:**
- Accounts: ACC-01 to ACC-08.
- Profiles: PRO-01 to PRO-08.
- Client verification: VER-03, phone part only. Ghana Card verification is in P2.
- Data rights and entity type: TAX-03.

**Out of scope here:**
- Ghana Card checks (P2).
- The admin application review UI (P7).
- LinkedIn or CV import (ACC-09, V1.5).
- Agency and team accounts (V2).
- Share cards and profile stats (V1.5).

## 2. Dependencies, gates, lanes

| Lane | Wave | Starts after | Owned directories |
|---|---|---|---|
| **L-AUTH** (backend) | W1 | Contracts Freeze (P0) | `packages/server/src/{auth,users}/**`, `apps/web/src/server/{auth,users}/**`, `apps/web/src/app/api/hooks/send-sms/**` |
| **L-ONB** (UI) | W2 | **⏳ Design Gate** + L-AUTH backend tasks ticked | `apps/web/src/app/(auth)/**`, `apps/web/src/app/(app)/onboarding/**`, `apps/web/src/app/(app)/profile/**`, `apps/web/src/app/(public)/f/**` |

**Shared files:**
- `apps/web/src/app/(app)/settings/**` is owned by L-ONB.
- L-AUTH exposes server actions only.
- New migrations follow the naming rule in 00 §1 rule 2, for example `202611xx_l-auth_users_settings.sql`.

**Hand-offs:**
- **To P2:** the `freelancer_profiles` CRUD and the application guard hook (`kycGuard`).
- **To P3:** the step-up OTP helper (T09), used for payout methods.

## 3. Tasks

### 3.1 L-AUTH (backend, W1)

- [ ] **V1-P1-T01 · Send SMS hook and SMS drivers** · lane: L-AUTH · features: ACC-01, ACC-04
  - **Do:**
    - Implement `POST /api/hooks/send-sms`. It verifies the Standard Webhooks signature with `SEND_SMS_HOOK_SECRET` and enforces per-number limits: at most 3 per 10 minutes and 10 per day, using `consume_rate_limit` keyed by the phone hash.
    - It also enforces `limits.sms_daily_cap` through `sms_log`.
    - It renders the OTP template `sms.otp` from the catalogue and sends it with `SMS_DRIVER`: `arkesel`, `hubtel` or `console`. It writes `sms_log`, storing only the phone hash.
    - It returns a Supabase hook error JSON when a limit is hit, so the auth UI shows `auth.otp.tooMany`.
    - In `supabase/config.toml` and the staging dashboard, enable phone auth with an OTP expiry of 5 minutes and a length of 6.
  - **Accept:**
    - With the console driver, `signInWithOtp({ phone })` logs the code.
    - An invalid signature returns 401.
    - The 4th request inside 10 minutes is refused.
    - Arkesel sends a real SMS with sender ID "GigWura" on staging.
  - **Test:** `packages/server/src/auth/sendSmsHook.test.ts` (signature, limits, cap), `e2e/auth-phone-otp.spec.ts` (console driver, OTP read from the test log endpoint).
  - **Refs:** §4.1, 02 §1.3.

- [ ] **V1-P1-T02 · Email/password and Google OAuth** · lane: L-AUTH · features: ACC-01
  - **Do:**
    - Configure the email provider with confirmation on and the Supabase email templates rewritten with catalogue copy (through `supabase/templates/*.html`).
    - Configure Google OAuth with redirect `/auth/callback`.
    - Implement `apps/web/src/app/(auth)/auth/callback/route.ts`. It exchanges the code for a session, then routes the user to `/onboarding` if `users.onboarding` is empty, or to `/dashboard` otherwise.
    - Add the password reset flow.
    - Add Turnstile CAPTCHA on sign-up, sign-in and OTP in staging.
  - **Accept:**
    - Sign-up by email sends a confirmation (Inbucket locally).
    - Google sign-in lands on onboarding the first time.
    - A reset link works once.
  - **Test:** `e2e/auth-email.spec.ts`, `e2e/auth-callback.spec.ts` (with a mocked OAuth provider through the Supabase local `[auth.external.google]` test config, or a callback-only unit test).
  - **Refs:** 02 §2.

- [ ] **V1-P1-T03 · User bootstrap and mode selection** · lane: L-AUTH · features: ACC-02
  - **Do:**
    - Confirm the P0 trigger creates `public.users` for all three sign-up methods.
    - `chooseModes({ client: boolean, freelancer: boolean })` sets `is_client`/`is_freelancer`, sets `active_mode`, creates empty `client_profiles` and/or `freelancer_profiles` rows, and writes `onboarding.{mode}='started'`.
    - `switchMode(mode)` only works for modes the user already has. It sets `active_mode` and returns the redirect.
    - `addMode(mode)` lets a client become a freelancer later, and the other way round.
  - **Accept:**
    - The user can't switch to a mode they don't have.
    - Choosing both creates two profiles.
    - RLS allows a self-update of `active_mode` only.
  - **Test:** `packages/server/src/users/modes.test.ts`, `supabase/tests/rls/users.test.ts`.
  - **Refs:** 03 §2.1.

- [ ] **V1-P1-T04 · Client profile** · lane: L-AUTH · features: ACC-07, TAX-03
  - **Do:**
    - `saveClientProfile(input)` validates against the Zod schema (name, optional business name, **entity_type**, industry, team size, region, city, links) and upserts under the owner.
    - `completeClientOnboarding()` requires name, entity type, region and a verified phone or email, then sets `onboarding.client='done'` and `verified_phone` when the phone is verified.
    - When the entity type is `company`, `ngo` or `government`, it sets the `wht_note` flag used by P3 receipts (D-003).
  - **Accept:**
    - A client can't edit `stats` or `verified_*`.
    - The entity type is required.
    - Onboarding is "done" only when the required fields are present.
  - **Test:** `packages/server/src/users/clientProfile.test.ts`, `supabase/tests/rls/client_profiles.test.ts`.
  - **Refs:** 01 D-003.

- [ ] **V1-P1-T05 · Freelancer profile CRUD and handle** · lane: L-AUTH · features: PRO-01 to PRO-04, PRO-06
  - **Do:**
    - Write the server actions `saveFreelancerProfile(partial)`, for save-as-you-go per wizard step, and `reserveHandle(handle)`.
      - `reserveHandle` normalises the handle to lowercase, checks `^[a-z0-9-]{3,30}$` and a reserved list (`admin`, `gigwura`, `support`, `help`, route names), checks uniqueness, and is only allowed while the application is in `draft` or `changes_requested`.
    - Enforce the field limits: headline ≤ 70, bio ≤ 1200, skills ≤ 15, tools ≤ 15, at least one language with a level.
    - Store rates as pesewas.
    - Refresh the denormalised snapshots by calling `refreshProfileSnapshots(userId)`, a stub that P4 completes for services.
  - **Accept:**
    - A duplicate handle returns `HANDLE_TAKEN`.
    - A client cannot set `application_status`, `kyc_status`, `badges`, `published` or `stats`. The RLS test proves the column grants.
  - **Test:** `packages/server/src/users/freelancerProfile.test.ts`, `supabase/tests/rls/freelancer_profiles.test.ts`.
  - **Refs:** 03 §2.1, §4.

- [ ] **V1-P1-T06 · Portfolio and avatar uploads** · lane: L-AUTH · features: PRO-05
  - **Do:**
    - `createUploadUrl({ bucket, purpose })` returns a Supabase signed upload URL with a fixed path: `avatars/{uid}/avatar.webp` or `portfolio/{uid}/{itemId}/{n}.webp`, plus `-thumb.webp`. It checks MIME and size against the bucket rules. Write a client helper `apps/web/src/lib/upload/compressImage.ts` (browser-image-compression or a canvas) that does the following:
      - Converts images to WebP, longest side 1600 px, quality 0.8, at most 2 MB. Large PNGs are flattened.
      - Generates a 400 px thumbnail.
      - Strips EXIF.
    - Uploads PDFs (≤ 5 MB) as-is.
    - `savePortfolioItem` and `deletePortfolioItem` are subject to the 12-item cap trigger. `reorderPortfolio`.
  - **Accept:**
    - A 6 MB phone photo uploads as ≤ 2 MB WebP with a thumbnail.
    - A non-image MIME type is rejected.
    - A user cannot write into another user's path, which the storage RLS test covers.
  - **Test:** `apps/web/src/lib/upload/compressImage.test.ts` (jsdom canvas mock), `supabase/tests/rls/storage_portfolio.test.ts`.
  - **Refs:** 02 §8 points 4 and 6.

- [ ] **V1-P1-T07 · Application state machine** · lane: L-AUTH · features: ACC-06
  - **Do:**
    - `submitApplication()` checks the guard from [03 §3.1](../03-data-model.md#31-freelancer-application-application_status):
      - the profile is complete
      - `kycGuard(userId)` passes. In P1 this always returns `true` when the flag is off; P2 implements the real check.
      - no contact details appear in the bio or headline (`detectContactInfo()` from `packages/server/src/safety`; P1 provides a simple version and P6 hardens it).
    - Transition the application to `submitted` and set `application.submitted_at`.
    - Notify ops: create an admin notification through `notify` to the ops role group. The P7 queue reads the table.
    - `resubmitApplication()` works from `changes_requested`.
    - The admin actions `approveApplication`, `requestChanges(reasons, note)` and `rejectApplication(reasons, note)` are implemented here as services. P7 builds their UI.
      - Each writes `audit_logs`.
      - On approval it sets `published=true` (unless the user is suspended or availability is `away`) and grants the `verified_id` badge if `kyc_status='verified'`.
      - The freelancer gets an `application_decided` notification.
  - **Accept:**
    - All 03 §3.1 transitions are enforced.
    - An illegal transition throws.
    - Approval makes `/f/[handle]` return 200 for anonymous users. Before approval it returns 404.
  - **Test:** `packages/server/src/users/application.test.ts`, `supabase/tests/rls/public_freelancer_profiles.test.ts`.
  - **Refs:** 01 D-008.

- [ ] **V1-P1-T08 · Availability** · lane: L-AUTH · features: PRO-08
  - **Do:**
    - `setAvailability({ status, returnDate?, message? })`.
    - When the status is `away`, P4 services are hidden from search through the snapshot field `availability`, and the profile shows the message.
    - A daily `prune`-family task resets `away` to `available` after the return date and notifies the user.
  - **Accept:**
    - `away` with a past return date flips back on the next daily run.
    - The snapshot is refreshed.
  - **Test:** `packages/server/src/users/availability.test.ts`.
  - **Refs:** research PRO-08.

- [ ] **V1-P1-T09 · Step-up OTP helper** · lane: L-AUTH · features: ACC-05
  - **Do:**
    - `requireRecentOtp(ctx, purpose)` checks that the session's `amr` includes `otp` within the last 10 minutes, or that a `step_up_tokens` record exists (a short TTL row created after `supabase.auth.reauthenticate()` with the verified nonce).
    - The client helper `useStepUp()` opens the OTP sheet and calls `reauthenticate` then `verifyOtp({ type: 'reauthentication' })`. It returns a token the server action accepts.
    - Used by P3 for payout methods and manual withdrawals, and by P1 for changing the phone number.
  - **Accept:** a payout-method action called without step-up returns `errors.auth.stepUpRequired`, and succeeds once the step-up is done.
  - **Test:** `packages/server/src/auth/stepUp.test.ts`, `e2e/step-up.spec.ts`.
  - **Refs:** 04 §6.1 point 4.

- [ ] **V1-P1-T10 · Settings, notification prefs, data rights** · lane: L-AUTH · features: ACC-08
  - **Do:**
    - `updateNotificationPrefs` covers email per type and SMS for money events. The defaults are on for money and off for marketing.
    - `changePhone` requires step-up.
    - `requestDataExport()` creates a JSON export (profile, contracts summary, messages metadata, payments and payouts) through a `data_export` task. It stores the file in a private bucket path for 7 days and emails a signed link.
    - `requestAccountDeletion()`:
      - It is blocked while there are active contracts, funded milestones or a non-zero wallet, and returns those reasons.
      - Otherwise it sets `status='deleted'`, anonymises the profile and schedules hard deletion of personal data after 30 days. Ledger and receipt rows are kept, with the user's name replaced by a pseudonym.
  - **Accept:**
    - The export link works once and only for the owner.
    - Deletion is refused while the wallet holds a balance.
  - **Test:** `packages/server/src/users/dataRights.test.ts`.
  - **Refs:** 01 §7 Privacy.
  - **Note:** this needs `task_type` values `data_export` and `account_purge`. Ask the Lead for the migration.

- [ ] **V1-P1-T11 · Public profile data loader** · lane: L-AUTH · features: PRO-01, PRO-07
  - **Do:**
    - Write `getPublicProfile(handle)`. It reads `public_freelancer_profiles` plus portfolio, badges, published reviews (an empty list until P6) and published services (empty until P4), and returns a typed DTO with no private fields.
    - Enable ISR with `revalidate=300`.
    - Call `revalidateTag('profile:{uid}')` on profile save.
  - **Accept:**
    - An unpublished handle returns `notFound()`.
    - The DTO contains no application, KYC or stats-internal fields.
  - **Test:** `packages/server/src/users/publicProfile.test.ts`.
  - **Refs:** 03 §4 (views).

### 3.2 L-ONB (UI, W2 ⏳ Design Gate)

- [ ] **V1-P1-T12 · Auth screens** · lane: L-ONB · features: ACC-01, ACC-04 · ⏳ Design Gate
  - **Do:**
    - Pages:
      - `/sign-up`: phone first, with email and Google as options.
      - `/sign-in`.
      - `/otp`: 6-digit input with autofill (`autocomplete="one-time-code"`), a resend countdown of 30 s, then 60 s, then disabled after 3.
      - `/reset` and `/reset/confirm`.
    - Phone input: Ghana `+233` prefix, accepts `024…` or `24…` and normalises to E.164.
    - Error states come from the catalogue.
  - **Accept:**
    - Works at 360 px.
    - Keyboard type is numeric for the phone and OTP fields.
    - Every string comes from `auth.*`.
    - axe shows no violations.
  - **Test:** `e2e/auth-phone-otp.spec.ts`, `e2e/auth-email.spec.ts` (UI parts), `e2e/a11y-auth.spec.ts`.
  - **Refs:** 07 §auth.

- [ ] **V1-P1-T13 · Mode choice and client onboarding** · lane: L-ONB · features: ACC-02, ACC-03, ACC-07 · ⏳ Design Gate
  - **Do:**
    - Step `/onboarding/start`: "I want to hire", "I want to work", or both.
    - Client wizard with 2 steps:
      1. About you or your business, including the entity type, explained in plain words.
      2. Region and links.
    - A completeness meter.
    - Finish on `/dashboard`.
  - **Accept:**
    - Steps save as you go, so refreshing the page keeps the data.
    - The back button works.
    - It can be completed in under 2 minutes on mobile.
  - **Test:** `e2e/onboarding-client.spec.ts`.
  - **Refs:** 01 J2 step 1.

- [ ] **V1-P1-T14 · Freelancer onboarding wizard** · lane: L-ONB · features: ACC-03, PRO-01 to PRO-06 · ⏳ Design Gate
  - **Do:** `/onboarding/freelancer`, multi-step with save-as-you-go:
    1. Photo (real face; shows the guidelines), display name and handle with a live availability check.
    2. Headline and bio, with a character counter and tips.
    3. Categories, subcategories, skills (typeahead from the taxonomy plus free text) and tools.
    4. Languages and levels, region and city.
    5. Rates: hourly guide, "starting from" and monthly. Shows a GHS hint that market ranges are coming later.
    6. Experience, education and certifications (optional).
    7. Portfolio: at least 1 item, through the upload helper.
    8. Ghana Card verification. This links to the P2 screens; P1 ships a placeholder step.
    9. Review and submit.
    - A completeness meter.
    - Contact-detail warnings inline in the bio.
  - **Accept:**
    - Submit is disabled until the guard passes. The UI lists what is missing using the same guard response.
    - On a throttled 3G connection, each step loads in under 2 s after the first.
  - **Test:** `e2e/j1-freelancer-onboarding.spec.ts` (P1 part: through submit with `kyc_required_for_approval=false`).
  - **Refs:** 03 §3.1.

- [ ] **V1-P1-T15 · Application status page** · lane: L-ONB · features: ACC-06 · ⏳ Design Gate
  - **Do:**
    - `/onboarding/status` shows one of: submitted (with the 48-hour target), changes requested (with the reason codes in human copy and an "Edit and resubmit" button), rejected (reason and support link), or approved (with a link to the public profile and "Create your first service", the P4 entry point).
  - **Accept:** each state renders from fixtures. Resubmitting works end to end.
  - **Test:** `e2e/application-status.spec.ts`.
  - **Refs:** 07 §onboarding.status.

- [ ] **V1-P1-T16 · Profile editor and availability toggle** · lane: L-ONB · features: PRO-01 to PRO-08 · ⏳ Design Gate
  - **Do:**
    - `/profile/edit` uses the same sections as the wizard, as tabs, plus portfolio management (reorder, delete).
    - An availability toggle sits in the header menu.
    - Significant edits after approval (headline, bio, categories) are allowed without a new review in V1. Moderation can still act on reports.
  - **Accept:** edits appear on the public profile within 5 minutes (ISR), or immediately via `revalidateTag`.
  - **Test:** `e2e/profile-edit.spec.ts`.
  - **Refs:** none.

- [ ] **V1-P1-T17 · Public profile page `/f/[handle]`** · lane: L-ONB · features: PRO-01, PRO-02, PRO-05, PRO-07 · ⏳ Design Gate
  - **Do:**
    - The page is SSR or ISR and shows:
      - photo, name, headline, badges (Verified, ICAG, and so on), region
      - languages, availability, rates
      - bio, skills, tools
      - portfolio grid using thumbnails and a lightbox
      - reviews (P6 fills them) and services (P4 fills them)
      - "Message" and "Invite to job" actions for signed-in clients
    - OG and Twitter meta tags, with a generated OG image (`opengraph-image.tsx`, static layout).
    - A "Share profile" button using the Web Share API, with copy-link and WhatsApp-link fallbacks.
    - Data-saver: portfolio images load on tap when `Save-Data` is on.
  - **Accept:**
    - LCP ≤ 2.5 s on Fast 3G (Pixel 7 profile).
    - The page has no JS beyond the share and lightbox islands.
    - Not-published profiles return 404.
  - **Test:** `e2e/public-profile.spec.ts`, `e2e/perf-public-profile.spec.ts` (Lighthouse CI budget).
  - **Refs:** 01 §7 Performance.

- [ ] **V1-P1-T18 · Settings pages** · lane: L-ONB · features: ACC-05, ACC-08 · ⏳ Design Gate
  - **Do:** `/settings` with these sections:
    - Account: name, email, phone (step-up).
    - Modes: add or switch.
    - Notifications: preferences.
    - Privacy: data export, delete account, showing the blocking reasons.
    - Security: sign out of all sessions.
  - **Accept:** each action shows a success toast. Delete shows its blockers.
  - **Test:** `e2e/settings.spec.ts`.
  - **Refs:** 07 §settings.

## 4. Reference snippets

### 4.1 Send SMS hook (Standard Webhooks)
```ts
// apps/web/src/app/api/hooks/send-sms/route.ts
import { Webhook } from 'standardwebhooks';
import { sendOtpSms } from '@gigwura/server/auth/sms';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  const payload = await req.text();
  const headers = Object.fromEntries(req.headers);
  const secret = process.env.SEND_SMS_HOOK_SECRET!.replace('v1,whsec_', '');
  let event: { user: { id: string; phone: string }; sms: { otp: string } };
  try { event = new Webhook(secret).verify(payload, headers) as typeof event; }
  catch { return new Response('invalid signature', { status: 401 }); }

  const res = await sendOtpSms({ phone: `+${event.user.phone.replace(/^\+/, '')}`, otp: event.sms.otp });
  if (!res.ok) {
    // Supabase surfaces this message to the client as an auth error
    return Response.json({ error: { http_code: 429, message: res.reason } }, { status: 429 });
  }
  return Response.json({});
}
```
```ts
// packages/server/src/auth/sms.ts (sketch)
export async function sendOtpSms({ phone, otp }: { phone: string; otp: string }) {
  const key = `otp:${hmac(phone)}`;
  if (!(await consumeRateLimit(key + ':10m', 3, 3 / 600)) || !(await consumeRateLimit(key + ':1d', 10, 10 / 86400)))
    return { ok: false as const, reason: 'auth.otp.tooMany' };
  if (await smsDailyCapReached()) return { ok: false as const, reason: 'auth.otp.unavailable' };
  const text = t('sms.otp', { code: otp });   // "Your GigWura code is {code}. It expires in 5 minutes. We will never call you for this code."
  await smsDriver().send({ to: phone, text, senderId: env.SMS_SENDER_ID });
  await logSms({ toHash: hmac(phone), template: 'otp' });
  return { ok: true as const };
}
```
Confirm the exact hook payload field names against the current Supabase "Send SMS Hook" docs during T01. Record any difference here.

### 4.2 Arkesel driver (V2 SMS API)
```ts
// packages/server/src/notify/sms/arkesel.ts
export const arkesel: SmsDriver = {
  async send({ to, text, senderId }) {
    const res = await fetch('https://sms.arkesel.com/api/v2/sms/send', {
      method: 'POST',
      headers: { 'api-key': env.SMS_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: senderId, message: text, recipients: [to.replace('+', '')] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`arkesel ${res.status}`);
  },
};
```
The endpoint and payload come from Arkesel's public V2 docs. Verify them in T01 before use, and keep the Hubtel driver interface-compatible.

### 4.3 Profile completeness guard (shared by UI and server)
```ts
// packages/shared/src/guards/profileComplete.ts
export function profileCompleteness(p: FreelancerProfileDraft, portfolioCount: number) {
  const missing: string[] = [];
  if (!p.avatarPath) missing.push('photo');
  if (!p.headline?.trim()) missing.push('headline');
  if ((p.bio ?? '').trim().length < 80) missing.push('bio');
  if (!p.categoryIds?.length) missing.push('category');
  if ((p.skills ?? []).length < 3) missing.push('skills');
  if (!(p.languages ?? []).length) missing.push('language');
  if (portfolioCount < 1) missing.push('portfolio');
  return { complete: missing.length === 0, missing, percent: Math.round(((7 - missing.length) / 7) * 100) };
}
```
The UI maps each `missing` item to `onboarding.freelancer.missing.{item}`.

## 5. Exit criteria
- [ ] All V1-P1 tasks are ticked under 00 §6.
- [ ] Sign-up by phone (console driver locally, Arkesel on staging), email and Google all work end to end.
- [ ] A freelancer can complete the profile and submit. An admin service call approves them. `/f/[handle]` goes live and meets the performance budget.
- [ ] The RLS tests prove that no client can write server-only profile columns.
- [ ] `e2e/j1-freelancer-onboarding.spec.ts` passes the P1 portion. P2 extends it with KYC.
