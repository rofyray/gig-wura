# GigWura PRD set

GigWura is a Ghana-first freelance marketplace for accounting, digital marketing and admin or VA work. It is paid in cedis through mobile money, and every payment is protected by **SecurePay**. This folder is the implementation PRD set. The research behind it is in [../GigWura-Feature-Research.md](../GigWura-Feature-Research.md).

**Current status:** see the status board in [00-DRIVER.md §7](00-DRIVER.md#7-status-board-the-lead-keeps-this-current).

## Reading order
| # | File | What it is |
|---|---|---|
| 0 | [00-DRIVER.md](00-DRIVER.md) | **Start here.** The Lead's runbook: rules, phases, parallel waves and lanes, gates, Definition of Done, status board and progress log |
| 1 | [01-product-requirements.md](01-product-requirements.md) | What V1 is and isn't, the decisions log (D-001 onward), personas, V1 scope, journeys J1 to J8, and non-functional requirements |
| 2 | [02-architecture.md](02-architecture.md) | The stack (Vercel plus Supabase), hosting decision, system diagram, repo layout, environments, security model and cost guardrails |
| 3 | [03-data-model.md](03-data-model.md) | Postgres tables, state machines, RLS and grants, indexes and enums. **This is the contract between lanes.** |
| 4 | [04-securepay-payments.md](04-securepay-payments.md) | Paystack integration, fee maths, the double-entry ledger, funding, release, payouts, refunds, test mode and edge cases |
| 5 | [05-identity-verification.md](05-identity-verification.md) | Ghana Card verification with Smile ID, data-handling rules, mock driver, sandbox identities and credential badges |
| 5b | [06-design-system.md](06-design-system.md) | Approved design direction E: tokens, signature components (stamps, bands, milestone bar, money card, chat set), the component kit, app shell, screen patterns and Design Gate acceptance. Mockups are in [../design/mockups/](../design/mockups/). |
| 6 | [phases/](phases/) | **V1 phase files P0 to P8.** These hold the checkable tasks (`V1-Px-Tnn`) with Accept and Test lines. |
| 7 | [07-copy-deck.md](07-copy-deck.md) | Every user-facing string, written with the curate-with-taste skill. It is the source for `apps/web/messages/en-GH.json`. |
| 8 | [08-testing-qa.md](08-testing-qa.md) | Test pyramid, mocks, seeded personas, journey specs, time travel, ledger property tests, RLS coverage, performance and accessibility gates, CI, triage and the go/no-go checklist |
| 9 | [09-agent-playbook.md](09-agent-playbook.md) | Lane brief template, ready-to-paste briefs for every lane, how to launch them, coding standards, review protocol, conflict rules, copy workflow and what to do when blocked |

## V1 vs future
- **V1 (MVP and prototype, Paystack test mode and Smile ID sandbox).** This covers the P0 to P8 files in [phases/](phases/). V1 closes only when every task is ticked, the journeys pass on a real Android phone, and the user signs off ([00 §9](00-DRIVER.md#9-closing-v1)).
- **Future backlogs, unscoped, not to be built while V1 is open:**
  - [future/V1.5-fast-follow.md](future/V1.5-fast-follow.md)
  - [future/V2-growth.md](future/V2-growth.md)
  - [future/V3-later.md](future/V3-later.md)
- **Go-live** means registering the business, Paystack Manual Payouts and written approval, Vercel Pro and Smile ID live. It is a launch milestone (L-01 to L-11 in [04 §2.2](04-securepay-payments.md) and [05 §6](05-identity-verification.md)), not a version.
