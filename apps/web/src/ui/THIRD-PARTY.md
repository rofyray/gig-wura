# UI source and licences

The approved foundation uses free components only. On 2026-11-02, BoardUI CLI **0.5.9** installed the free component source into an isolated worktree with `boardui add … -y`. The [official getting-started page](https://www.boardui.com/getting-started) and [public source repository](https://github.com/BoardUI/boardui) identify the free collection as MIT licensed. The licence is preserved in `BOARDUI-LICENSE`.

The imported patterns were adapted into `primitives.tsx`, `MoneyInput.tsx` and `Table.tsx`. The generated BoardUI theme, Remix icon dependency, Motion dependency, template copy, sample photos and unused helper files were removed. GigWura tokens, React Aria behavior, Phosphor icons and copy-deck labels replace them. No Pro components or 21st.dev source were used.

| Requested component     | Free inventory checked        | GigWura implementation                                                                                            |
| ----------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Button, IconButton      | `button`, `icon-button`       | React Aria Button, matte tones and 44–56px controls                                                               |
| Input, Textarea, Field  | `input`, `textarea`           | React Aria TextField and accessible field wrapper                                                                 |
| MoneyInput              | `number-field`                | Custom React Aria NumberField, pesewas-only callback                                                              |
| OTP                     | `input-otp`                   | Single native-autofill field, numeric input, six-digit pattern; avoids six separate focus stops                   |
| Select, Combobox        | `select`, `combobox`          | React Aria labelled trigger, listbox and popover                                                                  |
| Checkbox, Radio, Switch | `checkbox`, `radio`, `switch` | React Aria, no skeuomorphism; green reserved for money switch                                                     |
| SegmentedControl, Chip  | `segmented-control`, `chip`   | RadioGroup and pressed Button                                                                                     |
| Tabs                    | `tabs`                        | React Aria Tabs with arrow-key navigation                                                                         |
| Sheet, Dialog           | `drawer`, `modal`             | React Aria modal overlay, focus containment, escape and focus restoration                                         |
| Toast, Notification     | `toast`, `notification`       | React Aria toast queue/region with keyboard navigation, plus status and notification items                        |
| Skeleton                | `skeleton`                    | Static reduced-motion-safe content placeholder                                                                    |
| FileUpload              | `file-upload`                 | React Aria FileTrigger; compression/storage integration remains with feature lanes                                |
| Meter                   | `meter`                       | Native labelled meter; React Aria 1.17 fallback multi-role attribute triggered axe 4.11, so native semantics used |
| Avatar                  | `avatar`                      | Initials only                                                                                                     |
| Pagination              | `pagination`                  | Labelled native navigation with disabled boundary controls                                                        |
| Table                   | `table`, `data-table`         | TanStack core model and semantic HTML; admin/gallery only                                                         |
| Signature set           | Custom                        | Stamp, CategoryBand, MilestoneBar, MoneyCard and chat components                                                  |

Figtree's Google Fonts v9 TTF cmap does **not** contain U+20B5. `fonts/noto-sans-cedi.woff2` is the 3,220-byte variable Noto Sans subset for that single glyph, served locally through `unicode-range: U+20B5`. Its SIL Open Font License is in `fonts/OFL.txt`. `fonts/figtree-latin.woff2` is the unmodified Google Fonts Latin variable font (weights 300–900) previously fetched by Next/font, now bundled with `next/font/local` so builds need no font download. Its copyright notice and SIL Open Font License are in `fonts/FIGTREE-OFL.txt`. The cedi-only font remains first in the stack. Neither builds nor browsers request fonts from Google.
