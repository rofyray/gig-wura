# 06 · Design System: GigWura V1

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
> - **Status:** direction **E** was approved by the user on 2026-11-01 (decision D-021). This document is the **Design Gate** deliverable.
> - **Visual source:** the "E" row on the design canvas ([GigWura Design Directions](https://claude.ai/artifact/WNXp2JLLgPF9XwxRvkL5Jo)). The HTML of every mockup is copied into [`../design/mockups/`](../design/mockups/) for reference.
> - **Copy:** every word on screen comes from [07-copy-deck.md](07-copy-deck.md).

---

## 1. Direction in one paragraph

**Chat Desk + matte Ghana bands + stamps.**

- **Structure:** GigWura feels like a conversation. Hiring starts with "What do you need help with?" and quick-reply chips, the Workroom is a chat thread, and money appears as cards inside it.
- **Colour:** muted, matte versions of the Ghana flag colours act as quiet wayfinding. **Charcoal** marks accounting, **brick red** marks marketing and **ochre gold** marks admin and VA. **Green** is kept for one job only: **money and approvals**.
- **Stamps:** every money state (in SecurePay, delivered, paid, sent, refunded, in dispute) is shown as a slightly tilted, double-bordered **stamp**. Money states look official and are easy to scan.
- **Overall:** warm paper background, the Figtree typeface, rounded shapes, no photography and very little decoration. It is light on data and friendly on low-end Android phones.

**Thesis:** *Hiring that feels like a chat, money that feels like a receipt.*

---

## 2. Design principles (translation rules)

| # | Rule | Means in practice |
|---|---|---|
| 1 | **Conversation first** | The primary entry points are chat-shaped: the concierge prompt with chips, the Workroom thread and offers sent as chat cards. Long forms are broken into short, chat-paced steps. |
| 2 | **Colour is for finding, green is for money** | Category colours appear only as bands, squares and category headers. Green appears only on money actions (Pay, Approve and pay, Withdraw), money stamps, auto-payout toggles and the verified shield. |
| 3 | **Money looks official** | Amounts use tabular numbers and heavy weight. Money cards are charcoal with gold figures. Money statuses are stamps. Fee breakdowns use a dashed receipt rule above the total. |
| 4 | **Calm surfaces, strong text** | Borders and tints instead of shadows. One sheet shadow only. White cards on a warm paper ground. |
| 5 | **Data-light by default** | No hero imagery. Avatars use initials, unless the freelancer uploaded a photo, which is compressed. One variable font. Icons are tree-shaken. Skeletons instead of spinners. |
| 6 | **Thumb-first** | Primary actions sit at the bottom of the screen in a fixed action bar. Tap targets are 44 px or larger. One-handed reach on a 360 px wide Android phone. |

---

## 3. Tokens

### 3.1 Colour

#### Neutrals and surfaces
| Token | Hex | Use |
|---|---|---|
| `--gw-ground` | `#F1EEE7` | Page background, field fill on white cards |
| `--gw-surface` | `#FFFFFF` | Cards, sheets, app bars, chat bubbles from others |
| `--gw-line` | `#D9D2C4` | Field and chip borders, dashed receipt rules |
| `--gw-divider` | `#E8E3D8` | Row dividers inside cards |
| `--gw-ink` | `#23211E` | Primary text, primary (non-money) buttons, money cards, accounting band |
| `--gw-ink-2` | `#3B3732` | Long body text |
| `--gw-muted` | `#5C574F` | Secondary text, captions (6:1 on ground) |
| `--gw-on-dark` | `#FFFFFF` | Text on charcoal |
| `--gw-on-dark-muted` | `#CFC8BA` | Secondary text on charcoal |
| `--gw-scrim` | `rgba(35,33,30,0.55)` | Behind sheets and dialogs |

#### Matte Ghana palette
| Token | Hex | Role | Text on it |
|---|---|---|---|
| `--gw-charcoal` | `#23211E` | **Accounting and finance** band. Brand black. | `#FFFFFF` |
| `--gw-red` | `#A63D32` | **Digital marketing** band. Disputes, failures, destructive actions. | `#FFFFFF` (6.3:1) |
| `--gw-gold` | `#C49A3A` | **Admin and VA** band. "Delivered" stripe on the milestone bar. | `#23211E` (6.6:1). **Never white.** |
| `--gw-green` | `#2F6B4F` | **Money and approvals only** | `#FFFFFF` (6.3:1) |
| `--gw-green-hover` | `#24533D` | Pressed and hover state for green | `#FFFFFF` |
| `--gw-gold-on-dark` | `#D4B262` | Figures and labels on charcoal money cards | on `#23211E`: 7.9:1 |
| `--gw-ochre-text` | `#7A5B14` | Gold-family text and stamps on light surfaces | on white: 6.4:1 |

#### Tints (badges, avatars, soft fills)
| Token | Hex | Text colour |
|---|---|---|
| `--gw-tint-charcoal` | `#E6E2DA` | `#23211E` |
| `--gw-tint-red` | `#F3E1DD` | `#8E3329` |
| `--gw-tint-gold` | `#F3EAD3` | `#7A5B14` |
| `--gw-tint-green` | `#E3ECE4` | `#24533D` (money context only, such as the striped in-SecurePay segment) |

#### Category map (single source: `packages/shared/src/categories.ts`)
| Category id | Band | Tint | Chip square |
|---|---|---|---|
| `accounting-finance` | `--gw-charcoal` | `--gw-tint-charcoal` | charcoal |
| `digital-marketing` | `--gw-red` | `--gw-tint-red` | red |
| `admin-va` | `--gw-gold` | `--gw-tint-gold` | gold |

#### Brand marks
- The **flag stripe** is a 6 px, four-colour strip (red, gold, green, charcoal in equal parts). It appears only at the very top of public marketing pages.
- The **logo mark** is a 2×2 grid of the same four colours in a rounded tile with a 3 px "speech tail" corner, which nods to the chat model. A wordmark designer can replace it later. The mockup's version is the V1 placeholder.

### 3.2 Typography

- **Family:** **Figtree**, variable, weights 400 to 800, self-hosted with `next/font/google`. Use `display: swap` and the latin subset.
- **⚠️ P0 check: the cedi sign.** Confirm that Figtree contains the glyph **₵ (U+20B5)**.
  - If it does not, add it through `unicode-range` from a fallback: system Roboto on Android, which has it, or Noto Sans with a one-glyph subset.
  - Never fall back to "GHS" in the UI. The copy deck formats money as `GH₵ 1,250.00`.
- **Numbers:** `font-variant-numeric: tabular-nums` everywhere amounts or dates appear.

| Token | Size / line height | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 42 / 1.02 | 800 | -0.035em | Landing hero only |
| `title-1` | 26 / 1.15 | 800 | -0.02em | Screen titles |
| `title-2` | 22 / 1.2 | 800 | -0.02em | Section headings |
| `title-3` | 18 / 1.3 | 700 | 0 | Card titles |
| `body` | 16 / 1.5 | 400 | 0 | Default text, inputs (never below 16 px in inputs, to avoid iOS zoom) |
| `body-strong` | 16 / 1.5 | 700 | 0 | Emphasis, list titles |
| `body-sm` | 14 / 1.45 | 400 or 600 | 0 | Bubbles, card meta |
| `caption` | 13 / 1.4 | 400 | 0 | Hints, timestamps |
| `micro` | 12 / 1.35 | 700 | 0 | Badges and pills. **The minimum size.** |
| `stamp` | 10–11 / 1.15 | 800 | 0.08em, uppercase | Stamps only |
| `money-xl` | 42 / 1.05 | 800 | -0.03em | Wallet "Available" |
| `money-l` | 24–26 / 1.1 | 800 | -0.02em | Money cards, totals |
| `money-m` | 20 / 1.2 | 800 | 0 | Small balance tiles |

### 3.3 Spacing, radius, elevation, motion

- **Spacing:** 4 px base: `--space-1` is 4 px, then 8, 12, 14, 16, 18, 20, 24 and 32. The screen gutter is **14–18 px**. The gap between stacked cards is **8–10 px**.
- **Radius:**

  | Element | Radius |
  |---|---|
  | Chips, search fields, inputs in chat | `999px` |
  | Buttons | `16px` |
  | Cards and bubbles | `18–20px` |
  | Big money cards | `24px` |
  | Sheets (top corners) | `26px` |
  | Category band on a card | Inherits the card radius. The band sits flush at the top. |
  | Bubble tail corner | `6px`: bottom-left for others, bottom-right for the user |

- **Elevation:** none on cards, which use a `--gw-surface` card on `--gw-ground`. Sheets only: `0 -8px 24px rgba(35,33,30,0.12)`. Focus is not shown as elevation.
- **Focus:** a 3 px ring in `--gw-ink` with a 2 px offset in `--gw-surface`. It is always visible on keyboard focus.
- **Motion:**

  | Element | Behaviour |
  |---|---|
  | General transitions | 150–200 ms ease-out |
  | Sheets | Slide up in 220 ms |
  | Stamp on state change | Scales from 1.15 to 1 while settling into its −6° rotation, over 180 ms. Plays once, when the state changes, never in a loop. |
  | Confirming payment | A slow 1.2 s pulse on the money card's border |

  `prefers-reduced-motion` turns off all of these except opacity fades.

### 3.4 Iconography
- **Phosphor Icons**, **Regular** weight, through `@phosphor-icons/react`. Import each icon by name so they tree-shake, for example `import { Wallet } from '@phosphor-icons/react/dist/ssr'` in server components.
- **Sizes:**

  | Context | Size |
  |---|---|
  | Inline | 20 px |
  | Bottom navigation | 24 px |
  | Badges | 16 px |

- **Colour:** `currentColor`.
- **Accessibility:**
  - Decorative icons get `aria-hidden`.
  - Icon-only buttons need an `aria-label` from the copy deck.
- **Core set:**

  | Group | Icons |
  |---|---|
  | Navigation | `House`, `MagnifyingGlass`, `ChatsCircle`, `Briefcase`, `Wallet`, `UserCircle` |
  | Actions | `PaperPlaneRight`, `Paperclip`, `Plus`, `X`, `CaretLeft`, `Funnel` |
  | Trust and status | `ShieldCheck` (verified), `Clock`, `WarningCircle`, `CheckCircle`, `Star` |
  | Money and documents | `Receipt`, `Bank`, `DeviceMobile` (MoMo), `FilePdf` |

  **Never** use currency-dollar icons.

---

## 4. Signature components

These five components carry the identity. Build them first, in `apps/web/src/ui/signature/`.

### 4.1 `Stamp`: money states
```tsx
// apps/web/src/ui/signature/Stamp.tsx
type StampTone = 'green' | 'ochre' | 'charcoal' | 'red' | 'onDark';
export function Stamp({ label, tone, size = 'md' }: { label: string; tone: StampTone; size?: 'sm' | 'md' }) {
  return (
    <span
      className={cx(
        'inline-block uppercase font-extrabold tracking-[0.08em] leading-[1.15] border-[3px] border-double -rotate-6',
        size === 'sm' ? 'text-[10px] px-1.5 py-1' : 'text-[11px] px-2 py-1.5',
        toneClass[tone],
      )}
      data-stamp={tone}
    >
      {label}
    </span>
  );
}
```
- The visible label comes from the copy deck's `status.*` keys. The element also carries `aria-label`, the full status sentence (for example "Payment status: in SecurePay").

| Money state (enum) | Label key | Tone |
|---|---|---|
| milestone `funded` | `status.milestone.funded` → **IN SECUREPAY** | green (`onDark`/gold on money cards) |
| milestone `submitted` | **DELIVERED** | ochre (white on money cards) |
| milestone `released` | **PAID** | green |
| milestone `refunded` / `partially_refunded` | **REFUNDED** / **PART REFUNDED** | charcoal |
| milestone `in_dispute` | **IN DISPUTE** | red |
| payout `processing` | **SENDING** | ochre |
| payout `success` | **SENT** | green |
| payout `failed` / `reversed` | **NOT SENT** | red |
| payout `on_hold` | **ON HOLD** | charcoal |
| receipt | **PAID** / **REFUNDED** | green / charcoal |

**Rules:**
- **Stamps are only for money states.** Proposal, job, application, KYC and service statuses use a flat `Pill`: no rotation and no double border.
- **At most one stamp per card.**
- **Do not stamp a state that is still waiting** for money, such as `awaiting_funding` or `scheduled`. Those use a pill or plain text.

### 4.2 `CategoryBand`
- **Variants:**
  - `edge`: a 6–8 px bar flush along the top of a card.
  - `square`: 10 px with a 3 px radius, inside chips and list rows.
  - `header`: a full background fill on category landing pages, with white text on charcoal and red, or charcoal text on gold.
- **Input:** a `categoryId`. The colour always comes from the category map, and is **never** passed in directly.
- **Restraint:**
  - At most one band per card.
  - Never use a band as decoration on pages that aren't about a category.
  - The flag stripe is the only multi-colour strip.

### 4.3 `MilestoneBar`
- **Purpose:** a contract's milestones or cycles shown as equal segments with a 4 px gap, 8–10 px tall.

| Segment state | Fill |
|---|---|
| released | solid green |
| funded / in SecurePay | green stripes (`repeating-linear-gradient(135deg, green 0 5px, tint-green 5px 10px)`) |
| submitted / delivered | gold stripes |
| scheduled / awaiting funding | 2 px `--gw-line` outline |
| refunded | charcoal tint |
| in dispute | red stripes |

- **Accessibility:** a summary line in text sits next to it, for example "1 paid · 1 delivered · 1 coming up". The bar itself is `aria-hidden`.
- **Monthly retainers** show the last 6 cycles.

### 4.4 `MoneyCard`
- **Look:** charcoal (`#23211E`) with a 24 px radius.
  - The label is in gold-on-dark.
  - The amount is `money-l` in white.
  - The sub-line is `on-dark-muted`.
  - An optional stamp sits on the right (tone `onDark`: gold or white).
- **Used for:**
  - in-chat milestone cards
  - the wallet's "Available" hero
  - the pay sheet total (light variant: ground fill and a dashed rule)
- **Confirming state:** a pulsing border with the copy `securepay.confirming.*`.

### 4.5 Chat set
| Component | Spec |
|---|---|
| `Bubble` | Others: white, tail bottom-left. Self: `--gw-tint-charcoal`, tail bottom-right. Max width 80%. `body-sm` text. An optional sender line in `micro`, coloured by the sender's main category. |
| `SystemLine` | A centred `caption` in a `--gw-divider` pill, for dates and events ("Milestone 2 funded") |
| `MaskNotice` | A centred `caption` that shows when contact details were hidden (copy `messages.masked.*`) |
| `QuickChips` | Wrapping chips, each with an optional category square. They become a sentence in the composer when tapped. |
| `Composer` | An attach icon button (44 px), a pill input (44–48 px) and a send button (charcoal, round). A two-row variant puts an action row above it. |
| `ActionBar` | Fixed at the bottom of the Workroom, with the contextual primary actions (for example *Ask for changes* in charcoal outline and *Approve and pay* in green) above the composer |
| `DeliveryCard` | A file row (`FilePdf` icon, name, count) stacked on a `MoneyCard` |
| `OfferCard` | Title, terms summary, `MilestoneBar` preview, and Accept (green) or Decline (charcoal outline) |

---

## 5. Component kit

**Base:** **BoardUI Starter (free tier)**, which is React 19, Tailwind CSS 4 and **React Aria**, installed with `npx boardui add <component>`. The free licence covers unlimited projects. The paid Pro tier is **not** used.

**Restyling:** components are copied into `apps/web/src/ui/` (BoardUI's model is "copy into your repo") and reskinned through our tokens in §3. Where a component we need isn't in the free tier, build it directly on **React Aria** primitives.

**P0 check:** confirm which components are in the free tier and record the result in the table below.

| Our component | Source | Notes |
|---|---|---|
| Button (primary charcoal, money green, outline, ghost, destructive red) | BoardUI Button | 52 px tall on mobile (56 px for the main pay action), radius 16 |
| IconButton | BoardUI Icon Button | 44 px minimum |
| Input, Textarea, Field (label, hint, error) | BoardUI Input / Textarea | Labels are always visible (no placeholder-only fields). Error text sits below the field in red. |
| MoneyInput | Custom on React Aria NumberField | Shows `GH₵` and emits pesewas (P0-T04) |
| OTP input | BoardUI Input OTP | Phone sign-in, step-up, withdrawals. Supports `autocomplete="one-time-code"`. |
| Select / Combobox | BoardUI Select / Combobox | Region, language and bank lists |
| Checkbox, Radio, Switch | BoardUI | The auto-payout toggle uses a Switch with a green "on" state (money) |
| SegmentedControl | BoardUI Segmented Control | Packages or Freelancers, tier picker |
| Chip / FilterChip | BoardUI Chip | Pressed state in charcoal |
| Tabs | BoardUI Tabs (pill variant) | Workroom secondary views (Files, Deliveries, Activity) |
| Sheet / Drawer | BoardUI Drawer (bottom) | The pay sheet, filters, offer composer |
| Dialog | BoardUI Modal | Destructive confirmations only |
| Toast | BoardUI Toast | Bottom, above the action bar |
| Notification list item | BoardUI Notification | The notification centre |
| Skeleton | BoardUI Skeleton | Every async list |
| FileUpload | BoardUI File Upload | Client-side compression hook before upload |
| Meter | BoardUI Meter | Proposal allowance ("12 of 30 left this month") |
| Avatar | BoardUI Avatar | Initials fallback on the category tint |
| Pagination | BoardUI Pagination | Admin console |
| Table | BoardUI Table (TanStack) | **Admin console only** |
| Stamp, CategoryBand, MilestoneBar, MoneyCard, chat set | **Custom** (§4) | The identity components |

**Icons:** Phosphor (§3.4). The 21st.dev icon catalogue is a browsing aid only. Community components from 21st.dev may be used as *reference*, but copying one needs a licence check per component, recorded in `docs/design/third-party.md`.

---

## 6. App shell and layout

### 6.1 Mobile (default, at 360–430 px)
- **Top app bar:**
  - 56 px tall, white.
  - The back button is a 44 px `CaretLeft` icon.
  - The title is `title-3`. Inside a contract it is the counterpart's name with the contract title below it.
  - An optional trailing text action, such as "Details".
- **Category screens** use a `header` band in place of the white app bar.
- **Bottom navigation:** 5 tabs, 64 px tall, active state in charcoal with a filled icon. The tabs depend on the active mode.

  | Client mode | Freelancer mode |
  |---|---|
  | Home (`House`) | Home |
  | Explore (`MagnifyingGlass`) | Jobs (`Briefcase`) |
  | Messages (`ChatsCircle`, unread dot) | Messages |
  | Contracts (`Receipt`) | Wallet (`Wallet`) |
  | Account (`UserCircle`) | Account |

  Switching mode lives in Account.
- **The bottom action bar replaces the bottom navigation** inside a Workroom, on checkout and in wizards.

### 6.2 Tablet and desktop
- **At 768 px and up:** content is centred with a max width of 720 px for chat and Workroom screens, and 1120 px for browse grids (2 columns, then 3 columns from 1024 px).
- **At 1024 px and up:** bottom navigation becomes a 240 px left rail.
- **The Workroom on desktop** uses two panes: the chat on the left, and the contract summary (milestone list, payments, files) on the right.
- **The admin console** is desktop-first: a dense layout with BoardUI Table, a left rail and a 1280 px max width. It is functional on tablet but not optimised for phones.

---

## 7. Screen patterns (V1)

For each screen group: the defining layout decisions. Copy comes from 07. Feature IDs come from the research catalogue.

| Screen group | Pattern | Mockup |
|---|---|---|
| **Landing** (public) | Flag stripe → app bar → eyebrow, display headline, body → **concierge chat card** (bubble, quick chips, composer) → two CTAs side by side (Find a freelancer in charcoal, Start earning in white) → category tiles with edge bands → a "How a job looks" mini-thread ending in a stamped MoneyCard → trust strip → FAQ accordion → footer | E-Landing |
| **Explore / category page** | Header band in the category colour with a search pill → segmented Packages or Freelancers → horizontal filter chips → service cards (edge band, avatar with initials, credential badge, verified shield, title, rating and region, price aligned right with tabular numbers, "/month" when monthly) | E-Browse |
| **Service page** | Gallery (compressed, swipeable, at most 4 items) → title → freelancer row → tier SegmentedControl → tier detail card (delivery days, revisions, features) → FAQ → reviews. The sticky action bar shows **Continue · GH₵ X** in charcoal, which opens the requirements step and then the pay sheet. | (build from §4–5) |
| **Freelancer public profile** `/f/[handle]` | Header with avatar, name, headline, badges, verified shield and a "languages spoken" row → about → services (cards) → portfolio grid (2 columns, thumbnails) → reviews. The sticky action bar has **Message** (charcoal outline) and **Request a quote** (charcoal). | (build) |
| **Post a job** | A chat-paced wizard: one question per step in a bubble, with answers given through chips, inputs or MoneyInput. The final step shows a summary card and **Post job**. Templates appear as chips on step 1. | (build) |
| **Proposals (client)** | List of proposal cards (freelancer row, price, timeline, first 2 lines of the cover letter, Shortlist/Decline). The proposal detail screen opens a chat with the freelancer. | (build) |
| **Proposal form (freelancer)** | Cover letter textarea with a counter → pricing (milestones builder or monthly) → **fee preview card** ("You'll receive GH₵ X after the GigWura fee") → allowance Meter → Send | (build) |
| **Messages inbox** | Rows: avatar, name, last message preview, time, unread dot, and a category square for the contract | (build) |
| **Workroom** | Thin category band → app bar (counterpart, contract title, Details) → MilestoneBar with its summary line → chat thread (bubbles, SystemLines, DeliveryCards, OfferCards, MaskNotice) → ActionBar + Composer. "Details" opens a sheet (desktop: the right pane) with milestones, payments, files and activity. | E-Workroom |
| **Pay into SecurePay** | Bottom sheet: title and counterpart → breakdown card (category edge band, line items, dashed rule, total in `money-l`) → 3-step explainer with numbered charcoal dots → MoMo PIN warning (gold tint, `DeviceMobile` icon) → green **Pay GH₵ X** → "MoMo, card or bank transfer · payments by Paystack". Then the Paystack popup. Then the **Confirming** state on the MoneyCard. | E-Pay |
| **Wallet** (freelancer) | Charcoal Available hero (`money-xl`, a **Withdraw** button, destination line). The button is the one exception to green money buttons: on a charcoal money card, money actions use a `--gw-gold-on-dark` fill with charcoal text so they stay legible. → a proportion strip (in SecurePay, clearing, available) → two balance tiles → payout history rows with stamps → auto-payout switch. "Payout accounts" opens the methods list and the add flow (network chips, number, name check "Is this you?"). | E-Wallet |
| **Onboarding** (both modes) | Chat-paced steps with a progress meter at the top. The freelancer flow ends on the application status screen (a pill, no stamp). | (build) |
| **KYC** | Calm, neutral screens (no bands): why we verify → consent → card details → selfie (Smile ID SDK in a sheet) → checking (skeleton and caption) → result. Verified shows the green `ShieldCheck` badge animation. | (build) |
| **Disputes and requests** | Request cards in chat, with a red edge band for disputes. The decision is shown as a SystemLine plus a MoneyCard split ("GH₵ 900 to Efua · GH₵ 600 back to you") with stamps. | (build) |
| **Reviews** | Rating rows with 4 dimensions (Phosphor `Star`, gold fill on filled stars, `--gw-line` on empty). Sealed state: "Your review is sealed until Efua reviews too." | (build) |
| **Admin console** | Desktop. Left rail with queues and counts → BoardUI Table with filters → detail drawer. Stamps and pills reuse the same components so ops staff see what users see. | (build; P7) |

---

## 8. States

| State | Pattern |
|---|---|
| **Loading** | Skeleton shapes that match the content. Never full-screen spinners. Money amounts show a skeleton bar, never "0.00". |
| **Empty** | A GigWura bubble with one sentence and one action, for example "No proposals yet. Invite freelancers to apply." with an **Invite** chip |
| **Error (inline)** | Red caption under the field with `WarningCircle`. The field border turns red. The message comes from `errors.*`. |
| **Error (page)** | Bubble-style message, a retry button, and the WhatsApp support link |
| **Offline** | A slim top banner in charcoal, "You're offline. We'll send this when you're back." Drafts are kept. |
| **Confirming payment** | Pulsing MoneyCard plus a caption. After 3 minutes the copy switches to the slow message. |
| **Success** | The stamp settles in, plus a toast. No confetti. |

---

## 9. Accessibility and performance contract

- **Contrast:** WCAG 2.2 AA for every text and background pair in §3.1 (ratios listed).
  - Gold always carries charcoal text.
  - Red and green always carry white text.
  - Muted text is never used on tints.
- **Never colour alone:**
  - Category is always named in text as well as shown by colour.
  - Stamps always carry words.
  - The milestone bar always has its text summary.
- **Touch and type:** targets 44 px or larger. Body text 16 px or larger. Nothing under 12 px except stamp text, which is decorative and backed by an `aria-label`.
- **Motion:** respect `prefers-reduced-motion` (§3.3).
- **Budgets:**
  - **Font:** Figtree variable, latin subset, one `woff2` of about 35–45 KB.
  - **Icons:** each a few hundred bytes.
  - **JavaScript:** 180 KB or less per route, gzipped.
  - **Images:** no hero images. Avatars and portfolio thumbnails are 400 px WebP.
  - **Smile ID SDK:** loaded only on the selfie step.
  - **Paystack Inline:** loaded only when the pay sheet opens.

---

## 10. Do and don't

| Do | Don't |
|---|---|
| Use green only on money actions, money stamps, auto-payout and the verified shield | Use green for links, chips or general primary buttons |
| One category band per card, flush at the top | Decorative stripes, kente motifs or flag graphics outside the flag stripe |
| Stamps for money states, pills for everything else | Stamps on job, proposal, application or KYC statuses |
| Charcoal for primary non-money actions | Red buttons, except for destructive confirmations |
| Initials avatars on category tints | Stock photos or generated "African professionals" imagery |
| Dashed receipt rule above totals | Gradients, glassmorphism, drop shadows on cards, emoji in UI |
| Chat-paced steps for long input | Long single-page forms on mobile |

---

## 11. Implementation snippet: Tailwind 4 theme

```css
/* apps/web/src/ui/tokens.css */
@import "tailwindcss";
@theme {
  --color-ground: #F1EEE7;
  --color-surface: #FFFFFF;
  --color-line: #D9D2C4;
  --color-divider: #E8E3D8;
  --color-ink: #23211E;
  --color-ink-2: #3B3732;
  --color-muted: #5C574F;
  --color-on-dark-muted: #CFC8BA;
  --color-charcoal: #23211E;
  --color-red: #A63D32;
  --color-gold: #C49A3A;
  --color-gold-on-dark: #D4B262;
  --color-ochre-text: #7A5B14;
  --color-green: #2F6B4F;
  --color-green-hover: #24533D;
  --color-tint-charcoal: #E6E2DA;
  --color-tint-red: #F3E1DD;
  --color-tint-gold: #F3EAD3;
  --color-tint-green: #E3ECE4;
  --font-sans: var(--font-figtree), ui-sans-serif, system-ui, Roboto, sans-serif;
  --radius-chip: 999px;
  --radius-button: 16px;
  --radius-card: 18px;
  --radius-money: 24px;
  --radius-sheet: 26px;
  --shadow-sheet: 0 -8px 24px rgba(35, 33, 30, 0.12);
}
```

---

## 12. Design Gate acceptance (for the Lead)

- [ ] `tokens.css` matches §3 and §11. `categories.ts` matches the category map.
- [ ] The signature components (§4) are built, with stories on the `/dev/ui` route covering every stamp tone, band variant, MilestoneBar state and MoneyCard state.
- [ ] The BoardUI free-tier components in §5 are installed and restyled. The free-tier check is recorded.
- [ ] Figtree's ₵ glyph is verified, or the fallback is configured.
- [ ] The five mockup screens (E row) are rebuilt in the app shell at 360 px and match the canvas, with real copy keys.
- [ ] axe is clean and contrast is spot-checked on all tokens.

When these are ticked, the Lead marks the **Design Gate** open in [00 §7](00-DRIVER.md#7-status-board-the-lead-keeps-this-current), and the W2 UI lanes start.
