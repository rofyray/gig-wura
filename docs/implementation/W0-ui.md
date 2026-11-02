# W0 UI foundation handoff

The UI helper implemented T04/T24 components and five **development-only** E-direction screens. These are static design fixtures; they do not fund, approve, withdraw, upload, authenticate or send messages through a backend. Contracts Freeze and the Design Gate remain for the Lead to assess. User design signoff has not been given for these rendered screens.

## Implemented

- Approved matte palette, spacing and type tokens, Figtree in the development layout, self-hosted cedi-only Noto Sans fallback, and direct typed Phosphor imports.
- Free BoardUI patterns adapted into accessible React Aria/native primitives; provenance and component-by-component inventory in `apps/web/src/ui/THIRD-PARTY.md`.
- MoneyInput accepts GHS and emits branded integer pesewas, including meaningful zero and empty input.
- Stamp with required accessible label, category-map bands, all milestone-bar states, MoneyCard states and the chat set.
- Mode-aware five-tab navigation, desktop rail, Workroom summary pane, bottom action/composer bar.
- `/dev/ui` catalogue and `/dev/ui/screens/{landing,browse,workroom,pay,wallet}` fixtures. `NODE_ENV=production` returns not found.
- `ToastProvider` owns an isolated React Aria queue (up to three recent messages visible, older entries promoted when dismissed). Outcomes persist by default; callers may opt into timeout only for noncritical notices. F6 reaches the toast region; close controls retain keyboard navigation. Mount the provider once around the application shell, with `aboveActionBar` on Workroom-like layouts; call `useToastQueue().add({ title, description? })` using translated copy. Toast APIs marked UNSTABLE in the pinned React Aria release are contained behind the local adapter.
- Stamps settle from scale 1.15 to 1 at −6° over 180ms only when their label/tone changes. Initial render and unrelated re-renders do not animate; reduced motion skips or cancels the animation.
- Interactive fixture behavior: quick chips populate the composer, messages append locally, browse search/filters work, tabs use arrow-key navigation, sheets/dialogs contain focus and dismiss, wallet switch works, pay demo shows confirming.

## Verification

- Full workspace typecheck and copy check pass with the Lead's two new stamp-accessibility copy keys and the top-level Vitest OXC JSX setting.
- Eight unit assertions cover stamp accessible names, category-map colours, last-six retainer cycles meaningful zero/pending amounts, the three-visible toast limit and persistent-by-default outcomes.
- Sixteen development browser checks pass: gallery axe, settled sheet/dialog axe, exact pesewas callback, clearing, keyboard tabs, quick-chip/send behavior, 44px control targets, five screens at 360px and 1280px with axe and no horizontal page overflow, representative fixture interactions, toast keyboard/dismissal/axe checks, and stamp state-change/reduced-motion checks.
- Production build passes; the separate production browser check verifies `/dev/ui` returns HTTP 404.
- Rendered evidence inspected for landing, browse, Workroom, pay and wallet. The initial wallet amount wrapping was corrected. The native meter replaced a React Aria fallback role that axe rejected. Modal accessibility checks wait for the entrance animation to settle. The toast region mounts when its first item becomes visible so its React Aria landmark registers correctly; the F6 regression caught and verifies this lifecycle edge case.
- Self-review applied the Design Beyond Defaults subtraction/copy pass and the React Best Practices checklist. No independent visual critic has reviewed this lane yet.

Run the development server and tests in separate terminals:

```sh
PATH=/private/tmp/gigwura-tools/node_modules/node/bin:$PATH pnpm --filter @gigwura/web dev --port 3104
```

```sh
E2E_BASE_URL=http://127.0.0.1:3104 E2E_DEV_UI=1 PATH=/private/tmp/gigwura-tools/node_modules/node/bin:$PATH pnpm exec playwright test e2e/a11y-primitives.spec.ts e2e/dev-ui-visual.spec.ts --project=desktop-chrome --workers=2
```

The temporary Node path is specific to this workstation; on a normal setup use Node 24 from `.nvmrc`. For the production boundary, build/start the app and run `a11y-primitives.spec.ts` with `E2E_BASE_URL` pointing at the production server and **without** `E2E_DEV_UI`.

Screenshots are test artifacts, not committed fixtures. The helper's reviewed copies are under `/private/tmp/gigwura-w0-ui/output/playwright/w0-ui/`, one PNG per screen and width. The test attaches fresh screenshots to its Playwright report on every run. Next.js development tooling is hidden only for screenshot capture.

## Integration and remaining checks

- Lead integrates root-layout Figtree, dependencies/lockfile, its generated copy catalogue and `oxc: { jsx: { runtime: 'automatic' } }` in Vitest. The lane intentionally does not commit the temporary worktree copies of those shared files.
- Runtime additions: `@phosphor-icons/react@2.1.10`, `react-aria-components@1.17.0`, `@tanstack/react-table@8.21.3`; `drizzle-orm@0.45.4` was added to the app at the Lead's request. `axe-core@4.11.1` is an app dev dependency.
- Add an explicit development-server CI step for these screens. Normal production E2E deliberately skips development-only tests and checks their 404 boundary.
- Catalogue copy overrides older mockup wording. The hero body, approval action and wallet hints are longer, so screen height and wrapping differ from the original 390px HTML. Fictional names/service records, file names, masked payout destinations and dates are sample data; interface text uses copy keys.
- No live feature wiring, compression/upload pipeline, final route JavaScript budget measurement, or user design signoff is claimed here. The feature lanes will wire the components; the Lead should retain these checks before calling 06 §12 complete.
