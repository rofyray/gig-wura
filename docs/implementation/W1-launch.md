# W1 dispatch queue

**Prepared; no W1 lane is running.** W0 has started, but the Contracts Freeze is not met and no `shared@1.0` tag exists. Do not create a misleading freeze tag merely to start workers.

| Lane | Brief | Initial batch | Status |
|---|---|---|---|
| L-PAY | [SecurePay](lanes/L-PAY.md) | 1 | Waiting for W0 |
| L-AUTH | [Auth/users](lanes/L-AUTH.md) | 1 | Waiting for W0 |
| L-KYC | [Verification](lanes/L-KYC.md) | 1 | Waiting for W0 |
| L-MSG | [Messaging/notify](lanes/L-MSG.md) | 2 | Waiting for W0 and a writer slot |
| L-ADM-A | [Admin](lanes/L-ADM-A.md) | 2 | Waiting for W0 and a writer slot |

This host supports four agents including the Lead, so start at most three lane writers concurrently. Each uses a `v1/<lane>` branch/worktree based on the freeze commit. Merge in driver order; prepare batch 2 when slots free. No background job or automation is implied by this queue.

Before dispatch: complete the remaining W0 work in [the checkpoint](W0-checkpoint.md), run local and hosted CI/E2E, review schema and policy coverage against PRD03, record the freeze in the driver, then tag. The Design Gate still requires the built component/screens review and user sign-off.
