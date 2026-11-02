# 05 · Identity Verification (Ghana Card) and Credentials

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
> - **Owner:** lane **L-KYC**.
> - **Implemented in:** [V1-P2](phases/V1-P2-identity-verification.md).
> - **Researched:** 2026-11-01. Items marked **[U]** must be confirmed with the provider before relying on them.

---

## 1. Provider decision (D-004)

### 1.1 Which providers are free?
**None offers free *live* Ghana Card checks.** Every real lookup against the NIA is paid per check from a prepaid wallet. What is free is building and testing in a sandbox:

| Provider | Free sandbox | Free live checks | Ghana Card + selfie matched to the NIA photo? | Verdict |
|---|---|---|---|---|
| **Smile ID** (smile.id) | Yes (`testapi.smileidentity.com`). Documented test identities. Third parties say it is free **[U]**. | No. Price is by quote (third-party estimates: about USD 0.30–1.00 per biometric check **[U]**) | **Yes.** Biometric KYC with `id_type: GHANA_CARD` checks selfie and liveness against the ID-authority photo. Ghana is enabled on request. | ✅ **Chosen** |
| Dojah | Yes (sandbox calls are never billed) | No (about USD 0.04–0.06 per call; minimum wallet top-up ₦50,000) | **No.** It only looks up the card number and returns names. There is no Ghana selfie match. | ❌ A number-only lookup is likely non-compliant with L.I. 2523 |
| Youverify | Yes | No (subscription) | **No Ghana Card product** (only passport, SSNIT and voter card) | ❌ |
| Prembly (IdentityPass) | No documented sandbox | No (about ₦1,530 per call in its docs sample) | Has a `gh/id-card-with-face` endpoint, but the NIA photo is not always available | Fallback |
| MetaMap | Not documented | No | Has a `gh/verify-card-facematch` endpoint | Fallback |
| QoreID | Not documented | No | Name match only | ❌ |
| Didit | **500 free checks a month, for good** | Yes, but only for OCR, liveness and face match against a *photo of the card* | **No NIA lookup** (it's on their roadmap) | ❌ It relies on a card image and visual matching, which L.I. 2523 bans |

### 1.2 Decision
- **Smile ID Biometric KYC (`GHANA_CARD`)** behind a `KycProvider` adapter.
- V1 runs against the **Smile ID sandbox**, plus a **`mock` driver** for local development and CI.
- Live checks are paid by GigWura (D-009). Get a written per-check quote before go-live.

### 1.3 Compliance (L.I. 2523, National Identity Register Amendment Regulations 2026)
- Verification must be **biometric**, against the card chip or the National Identity Register (NIR). Regulation 2523 bans photocopying or scanning the card, keeping card images, and relying on visual inspection.
- **Open question, logged in [11](../GigWura-Feature-Research.md#11-open-questions-and-items-to-verify-before-build) and on the launch checklist as L-08:** does a remote selfie-to-NIR match through an aggregator like Smile ID meet the regulation's "NIA-approved" wording? Confirm in writing with Smile ID and NIA, or get legal advice, before going live. This does not block the V1 prototype.
- **Consent.** Before any capture, show the consent screen (copy key `kyc.consent.*`). Store `consent_at` and pass the consent object to Smile ID.

---

## 2. Data handling rules (non-negotiable)

1. **Never store, fetch or log** Ghana Card images, document links, selfies or liveness frames. This covers the provider URLs `id_fields.photo_url`, `id_fields.document_link` and `image_links.selfie_image`. Strip them from the webhook payload before logging anything.
2. **What we store, in `kyc_verifications`:**
   - `provider_job_id`, `status`, `result_code`, `checks`
   - `verified_name`
   - `masked_id_number`, in the form `GHA-*******12-3` (the last 3 characters only)
   - `id_number_hash`: HMAC-SHA256 with `HASH_PEPPER` over the normalised number (uppercase, hyphens removed)
   - `attempt`, `consent_at`, `completed_at`
3. **The full ID number** is held only in memory for the length of the request, and is never written to the database or logs.
4. **Duplicate accounts.** A unique partial index on `id_number_hash where status='verified'` means one Ghana Card maps to one GigWura account. A second account that tries is set to `manual_review` and logged as a `duplicate_id` safety event.
5. **Sentry and logs** pass through a redaction filter. It drops any key containing `id_number`, `photo`, `selfie`, `image` or `document`, and redacts any `GHA-\d{9}-\d` pattern in strings.

---

## 3. Flow

```mermaid
sequenceDiagram
  participant F as Freelancer (browser)
  participant S as GigWura server
  participant SID as Smile ID
  F->>S: startVerification({ idNumber, givenNames, lastName, consent: true })
  S->>S: rate-limit, create kyc_verifications (initiated, attempt n, consent_at)
  S->>SID: POST /v3/token (product=biometric_kyc, country GH, id_type GHANA_CARD, id_number, names, callback_url, consent, user_id, partner_params.job_ref)
  SID-->>S: { token }  (JWT, 15 min)
  S-->>F: { token }
  F->>SID: Web SDK (cdn.usesmileid.com/inline/v12) captures selfie + liveness
  SID-->>F: onResult { job_id }
  F->>S: markSubmitted(verificationId, job_id)  -> status pending, UI "We're checking..."
  SID->>S: webhook (signed) result: clear | attention | block | error
  S->>S: verify signature, strip images, map result, update kyc_verifications + freelancer_profiles.kyc_status, badge, notify
```

### 3.1 Screens (designs come at the Design Gate; copy is in 07 §KYC)
1. **Why we verify.** Explains what we check, and that we never keep a copy of the card.
2. **Consent.** A checkbox plus a link to the privacy policy.
3. **Card details.**
   - Ghana Card number, masked-input format `GHA-XXXXXXXXX-X`.
   - Given names and surname, pre-filled from the profile and editable, with the hint "as printed on your card".
4. **Selfie.** The Smile ID SDK in a sheet. Tips: good light, no hat or glasses, hold the phone at eye level.
5. **Checking.** The "We're checking your details" state, usually under 2 minutes. The freelancer can leave the page and gets a notification when it's done.
6. **Result.**
   - Verified: show the badge.
   - Failed: give the reason in plain words and a "try again" button. Up to 3 attempts in 24 hours.
   - Manual review: the team will look within 48 hours.

### 3.2 Result mapping
| Smile ID result | Our status | Our checks | User message key |
|---|---|---|---|
| `clear` (ID found, face matched, liveness passed) | `verified` if the name matches as `exact` or `partial`, otherwise `manual_review` | all true | `kyc.result.verified` |
| `attention` / medium risk | `manual_review` | as returned | `kyc.result.review` |
| `block` + `spoof_detected` | `failed` (counts as an attempt) and a safety event | `liveness_passed: false` | `kyc.result.livenessFailed` |
| Face verification failed | `failed` | `face_match: false` | `kyc.result.faceNoMatch` |
| ID not found / invalid | `failed` | `id_found: false` | `kyc.result.idNotFound` |
| Unusable image | `failed`, with a free retry that does not count against the 3 | | `kyc.result.retakeSelfie` |
| Authority photo unavailable | `manual_review` | | `kyc.result.review` |
| Service unavailable / internal error | `pending`. A `kyc_retry_poll` task follows up, or the user is asked to retry later. | | `kyc.result.providerDown` |

The **name match** compares `verified_name` with the profile name. Both are normalised: uppercase, accents stripped, punctuation removed, split into tokens and treated as a set.
- **exact:** all tokens are equal.
- **partial:** at least 2 tokens overlap and the surname matches.
- **none:** anything else.

On success, the server does the following:
- Sets `freelancer_profiles.kyc_status = 'verified'` and `kyc_verified_at`.
- Grants the `verified_id` badge, which becomes visible on approval.
- Writes the `verification_result` notification.
- If the application is `submitted`, puts it at the top of the admin queue.

---

## 4. Adapter interface

```ts
// packages/server/src/kyc/types.ts
export interface KycProvider {
  name: 'smileid' | 'mock';
  /** Create a session/token for client-side capture. Never persist idNumber. */
  createSession(input: { verificationId: string; userId: string; idNumber: string; givenNames: string; lastName: string;
                         email?: string; phoneE164?: string; consentAt: Date; callbackUrl: string }): Promise<{ token: string; sdk: 'smileid-web' | 'mock' }>;
  /** Verify + parse an incoming webhook into a provider-neutral result (images stripped). */
  parseWebhook(req: { headers: Headers; rawBody: Buffer }): Promise<KycResult>;
  /** Optional poll for status when webhook is late. */
  fetchResult?(providerJobId: string): Promise<KycResult | null>;
}
export type KycResult = {
  providerJobId: string; verificationRef: string;           // our verificationId echoed via partner_params
  outcome: 'clear' | 'attention' | 'block' | 'error';
  reason?: 'spoof' | 'face_mismatch' | 'id_not_found' | 'unusable_image' | 'authority_photo_unavailable' | 'service_unavailable' | 'internal';
  verifiedName?: string; idNumberLast3?: string; rawResultCode?: string;
};
```

### 4.1 Smile ID implementation notes
- **Base URL:** `https://testapi.smileidentity.com` (sandbox) or `https://api.smileidentity.com` (production), selected by `SMILEID_ENV`.
- **Token:** `POST {base}/v3/token`.
  - Headers: `smileid-partner-id`, `smileid-api-key`.
  - Multipart body: `product=biometric_kyc`, `user_id={userId}`, `partner_params` (JSON: `{ job_ref: verificationId }`), and `payload` (JSON) containing `{ country: 'GH', id_type: 'GHANA_CARD', id_number, given_names, last_name, email|phone_number, callback_url, consent: { granted: true, granted_at, notice_language: 'EN', notice_privacy_policy_url } }`.
  - How to encode the nested JSON inside multipart is **[U]**. Confirm with the docs or support, using a sandbox call in P2-T02.
- **Web SDK:** loaded from `https://cdn.usesmileid.com/inline/v12/js/script.min.js`, which is not on npm. Load it dynamically, only on the selfie screen, so it adds nothing to other routes. Call `window.SmileIdentity({ token, product: 'biometric_kyc', callback_url, environment: 'sandbox'|'live', partner_details: { name: 'GigWura', policy_url, theme_color }, onSuccess, onClose, onError })`.
  - The exact config keys are documented at `docs.usesmileid.com/developer-resources/sdks/web/web-sdk/setup`. P2 records the final config in this file.
  - `onSuccess` returns only `job_id` and `user_id`, never the verdict.
- **Webhook verification:** compute `base64(HMAC_SHA256(key = SMILEID_API_KEY, data = Response-Timestamp + partner_id + "sid_request"))` and compare it, timing-safe, with the `Response-Signature` header. Reject timestamps older than 5 minutes.
- **Callback URL:** `https://<domain>/api/webhooks/smileid`. It must be HTTPS and allow-listed in the Smile ID portal.
- **Errors:** `402` means the wallet is empty (alert the admin and show "providerDown"). `422` means a validation error. `429` means rate limited for that ID number (tell the user to try later).

### 4.2 Mock driver (local and CI)
Used when `KYC_PROVIDER=mock`. `createSession` returns `{ token: 'mock_<verificationId>' }`. The client renders a fake "capture" step, and the server then posts a signed fake webhook to itself after 2 seconds.

The outcome depends on the **last digit of the ID number**:

| Last digit | Outcome |
|---|---|
| 0 | clear, with the name taken from the input |
| 1 | id_not_found |
| 2 | face_mismatch |
| 3 | spoof |
| 4 | attention (manual review) |
| 5 | unusable_image |
| 6 | service_unavailable |
| 7 | clear, with a different name (gives `manual_review` through name matching) |

### 4.3 Smile ID sandbox test identities (v3)
The ID number only needs to pass the `GHA-000000000-0` format. The **names** pick the scenario. Re-confirm these at `docs.usesmileid.com/developer-resources/essentials/testing-in-sandbox`.

| given_names | last_name | Scenario |
|---|---|---|
| Amina Fatou | Clearwater | clear |
| Obinna Chukwu | Twinley | face verification failed |
| Fatima Bello | Ghostwell | ID not found |
| Taiwo Adeyemi | Masquero | spoof detected |
| Thandiwe Nomsa | Fewflags | attention / medium risk |
| Kofi Mensah | Blurton | unusable image |
| Imran John | Facelessby | authority photo unavailable |
| Ngozi Ifeoma | Downsworth | service unavailable |
| Chidinma Obi | Glitchford | internal error |

The `sandbox_result` and `sandbox_status` fields can force outcomes. The legacy v1/v2 rule for the last digit (0 = success, 1 = not found, 2 = invalid format, 3 = DB unavailable) may also apply **[U]**.

---

## 5. Credentials (ICAG, ACCA, CIMA, CITG, CIMG): manual in V1

1. **Submission.** On the profile, under "Professional credentials", the freelancer adds:
   - the body and member number
   - whether they hold an ICAG practising licence
   - an optional certificate upload (PDF or image) to the private `credentials` bucket. This is a professional certificate, **not** a Ghana Card. The copy says so.
2. **Review.** An admin opens the **Verification queue**, checks the member on the body's public register or verification page, and marks it **verified** with an expiry date (end of the current subscription year) or **rejected** with a note.
   - ICAG: icagh.org member verification.
   - ACCA: the "Check an ACCA member" register.
3. **Badges.** Verified credentials grant badges: `icag_member`, `icag_practising`, `acca`, `cima`, `citg` or `cimg`.
4. **Restricted subcategories.** For example, `statutory-audit` requires `icag_practising`. This is enforced when publishing a service and when submitting a proposal.
5. **Expiry.** The `prune` / `expire_credentials` daily job flags credentials 30 days before they expire (notifying the freelancer) and removes the badge once expired.

---

## 6. Go-live checklist for KYC (launch items L-08 to L-11)
| # | Item |
|---|---|
| L-08 | Get written confirmation (from Smile ID and NIA, or a legal opinion) that the Smile ID biometric flow satisfies L.I. 2523 |
| L-09 | Complete Smile ID KYB: incorporation documents or tax record, plus director ID. Request Ghana enablement in production. |
| L-10 | Get a per-check price quote, fund the wallet, set a low-balance alert, and add the cost to the unit economics |
| L-11 | Allow-list the production callback URL, rotate the keys into the Vercel production environment, and switch `SMILEID_ENV=production` |
