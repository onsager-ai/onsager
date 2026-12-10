# Onsager UI Aesthetics Guidelines
Date: 2026-12-02 · Status: owner-approved · Topic: Product & Launch
Mirror of [onsager-ai/hayek#22](https://github.com/onsager-ai/hayek/pull/22), merged at `8890f28e2cb3b95e9058ec4cd22aba444b2b9119`.

## 1. Question

How can Onsager UIs feel polished while preserving styles people like?

## 2. Answer

> The general guidelines should be to let users feel comfortable when using mobile apps.

**Apply the shared UX rules, tokens, and 12-item checklist while preserving existing styles. Direction work starts with an interactive mockup. Polish ships in small PRs after CI, independent review, screenshots, and a recorded rollback step. The owner reviews polish on-device after shipping.**

- **Principles:** hierarchy, restraint, consistency, and optical balance; preserve house style.
- **Mobile comfort:** keep frequent actions within thumb reach, give content space, and make each tap respond visibly.
- **Tokens:** 4 px grid, size-scaled radii, 15 px minimum text, quiet neutrals, selective fills.
- **Gate:** 12 yes/no checks and matched phone/desktop, light/dark screenshots for internal review and rollback.
- **Practice:** direction work (new screen, redesign, or unclear direction) gets an interactive mockup; polish gets no mockup and ships under the process below.

### Shared UX Rules

See the [interface parity rules](interface-parity.md) for capabilities shared across product interfaces.

- **UI-01 — Deterministic Back and desktop breadcrumbs.** At `≤ 720 px`, omit Back on top-level roots and link drilled pages to their parent even on direct URL entry. At `> 720 px`, show clickable root-to-current breadcrumbs and omit Back.\
  **Why** — A predictable way back helps people explore on a phone without losing their bearings.
- **UI-02 — Inline or folded mobile controls.** At `≤ 720 px`, keep primary selectors beside the page title as in UI-25. Put other filters and secondary actions with the content they affect, inline in a section or behind its chip, menu, or sheet. Prevent controls from wrapping onto standalone lines.\
  **Why** — A compact header leaves more of the phone screen for content.
- **UI-03 — Keep internal state off public pages.** Omit internal lane names, decision and triage tags, private hostnames, and operator jargon from public-facing views.\
  **Why** — Familiar language makes public pages easier to scan on a phone.
- **UI-04 — Owner actions on Summary Home.** Show only items awaiting owner action on Home and in its inbox. Route team and lane alerts to lane views with at most one quiet summary link on Home.\
  **Why** — The owner can see what needs a response at a glance on a phone.
- **UI-05 — Consistent status and explained staleness.** Show “all clear” only in the absence of red or yellow alerts, set freshness thresholds to each source's actual cadence, treat normal in-flight backlog within that threshold as fresh, and give every stale or error state a plain-language cause or a named investigator. Match status icons to the message. “Nothing needs you” uses a neutral icon or plain text. Use a warning icon for a condition that warrants attention.\
  **Why** — People can trust the status at a glance and see why something needs attention.
- **UI-06 — Keyboard-only focus rings.** Use `:focus-visible` or keyboard modality to keep visible keyboard focus on buttons, chips, links, tabs, and dialog close buttons. Clear focus outlines after touch or pointer taps on each.\
  **Why** — Touch users see a clean tap response and keyboard users can always tell where focus is.
- **UI-07 — Persistent selections.** Preserve every filter, chip, tab, and segmented control across refresh and navigation, including top-level returns, using the URL hash or query and per-surface `localStorage` inside `try/catch`. Give the URL precedence, show **Reset** only for non-default selections, and have Reset restore defaults and clear the surface's URL parameters and stored entry. Verify refresh and navigation returns with automated browser journeys at `390 px` in Chromium and WebKit in product repositories.\
  **Why** — People can return to the same view on their phone without rebuilding their selections.
- **UI-08 — Drill-ins land on their target.** Give every tappable summary tile, block, alert, and chip a URL filter or item target. Apply URL filters, scroll the target below the sticky header and above the tab bar, and highlight it for about 1.5 seconds without a focus outline. Show the one-line notice “This item was resolved” if it is missing, and restore the summary's scroll on Back. Verify each tappable summary type with automated browser journeys at `390 px` in Chromium and WebKit in product repositories.\
  **Why** — People can find the detail they tapped and pick up where they left off on the summary.
- **UI-09 — Explicit loading, empty, and error states.** Preserve the layout during loading, explain empty states with a next step or show “Not connected” for opt-in integrations, and tell people what they can do when an error occurs. Keep the last successful value visible throughout a refresh. If refreshing fails, keep that value visible and mark it stale. Show “Unavailable” only after a failure when there is no previous value.\
  **Why** — People can tell whether to wait or act when a phone view has no result.
- **UI-10 — Zero layout shift.** Reserve space for images, charts, and banners so content stays in place during loading and interaction.\
  **Why** — A moving layout can make people lose their place or tap the wrong control.
- **UI-11 — Readable primary text and titles.** At `360–390 px`, wrap titles and key figures or make them expandable, and keep short counts such as `+5` intact. Check for zero silent clipping and sideways overflow.\
  **Why** — People can read key information on a phone without sideways scrolling.
- **UI-12 — Safe-area insets.** Apply the relevant `env(safe-area-inset-*)` values to sticky headers, bottom tab bars, and sheets on phones with notches or home indicators. A bottom bar uses the full bottom inset once, plus its defined normal padding. Check both insufficient and excess clearance on the rendered bar. Follow the [release check](../checks/ui/README.md#bottom-bar-release-check).\
  **Why** — Phone hardware and system gestures leave controls visible and reachable.
- **UI-13 — Light and dark mode parity.** In both themes, verify every surface, border, badge, chart, and focus ring against the applicable contrast targets and check for unstyled or invisible states.\
  **Why** — Content and controls stay legible when people change their phone's appearance.
- **UI-14 — Immediate tap feedback.** Show visible feedback within `100 ms` of every tap, clear the active state, prevent unintended WebKit tap-highlight flashes, and respect `prefers-reduced-motion`. Show a thin progress line or shimmer at the top of the screen throughout a refresh, including overlapping requests until the last one settles. Use a static line with reduced motion.\
  **Why** — People can tell that a tap registered without tapping again or relying on motion.
- **UI-15 — Restore scroll on Back.** When Back returns from a drilled detail, restore the parent page's previous scroll offset.\
  **Why** — People can resume reading a long list on their phone without finding their place again.
- **UI-16 — Minimum touch targets and spacing.** Give standalone controls an effective clickable area of at least `44 × 44 CSS px`, with a clear gap between neighboring hit areas. This includes buttons, navigation and table-of-contents links, list items whose only content is a link, and icon controls including heading permalinks. Links within a sentence or block of running text are exempt from the size requirement. Classify links by their role in the rendered content.\
  **Why** — Thumb taps reach the intended control even when adjacent actions are close.
- **UI-17 — Status in outcome terms, not process mechanics.** Show status and health in outcome or management terms (such as Needs you, Blocked, At risk, On track, or Parked), derived from progress against due dates, blockers, and pending actions rather than background run or worker state. Keep process activity behind a secondary disclosure.\
  **Why** — People can understand what needs attention at a glance on a phone without interpreting background activity.
- **UI-18 — Never truncate key owner text.** Let primary goals, titles, and action summaries wrap cleanly instead of cutting them off with ellipses (wrapping to two lines at most in compact lists).\
  **Why** — People can read the full purpose of an item on a phone without opening it or guessing.
- **UI-19 — Keep agent content off owner screens.** Keep raw Markdown, internal IDs, commit hashes, file references, hostnames, agent or worker jargon, and raw schema tags out of owner-facing content, including accessible names and descriptions. Hide agent announcements or show a single collapsed plain-text title.\
  **Why** — Plain language keeps phone views easy to scan and act on.
- **UI-20 — Target, comparison, due date, and freshness on every metric.** Pair every metric with its target or comparison baseline, its due date where applicable, and its freshness age. Show unscored metrics explicitly as “`not measured yet: <owner> measuring by <date>`”, and use color only for state against the target. Use the viewer’s configured timezone (falling back to the browser timezone when the viewer has no configured timezone) for Today and Yesterday, calendar boundaries, chart bins and labels, and displayed dates and as-of times. Compare partial periods through the same local time of day in that zone, such as today through 08:05 compared with yesterday through 08:05. Preserve the calendar day of date-only values such as due dates. Keep UTC timestamps in APIs and storage and retain exact UTC in diagnostic tooltips where provided. Omit raw UTC timestamps and the `Z` suffix from ordinary visible text. Apply the [viewer-local time check](#viewer-local-time-check) to affected views.\
  **Why** — People can judge a number’s meaning and freshness and compare partial days on the calendar they use.
- **UI-21 — Separate product pages from repository contributor docs.** Owner- and public-facing routes render dedicated product views, never raw repository `README.md`, pull-request instructions, or contributor file-path workflows such as `TEMPLATE.md` and repo-relative paths. Verify with an HTML/DOM gate that forbids contributor-workflow strings on owner- and public-facing routes.\
  **Why** — People can use a product page without being sent into repository work.
- **UI-22 — Reflow wide tables on phones.** At `≤ 520 px`, tables with `≥ 3` columns on index and report pages reflow into stacked blocks or cards instead of trapping readers in cramped horizontal scroll boxes. A narrow opt-out is allowed only for explicit matrix or code tables. Verify at `360` and `390 px` with Playwright, asserting tables and their scroll wrappers (e.g., `.table-wrap`) have `scrollWidth <= clientWidth`.\
  **Why** — Readers can scan multi-column information on a phone without squeezing or sideways scrolling.
- **UI-23 — Compute catalog counts.** Counts shown on index and library pages are computed at build or render time from the entries displayed, rather than maintained as prose totals. Verify with a build or CI assertion matching displayed counts against rendered entry counts.\
  **Why** — Readers can trust that a catalog's stated size matches what they can browse.
- **UI-24 — Never sum different units; every ratio names its unit.** Never add counts of different kinds of work (such as completed goals and merged PRs) into one combined total, chart series, or denominator. Display each unit separately (separate figures or separate chart series), and name the denominator unit explicitly on every ratio (for example “Cost per goal done” or “Interactions per merged PR”, never “Cost / unit” or “Interactions / unit”). Verify with an automated test that fails if distinct work units are summed or an unlabeled per-unit ratio is rendered.\
  **Why** — Mixing different units hides real progress and makes trends and costs misleading at a glance on a phone.

- **UI-25 — Use one shared page shell and global topbar per product.** Every application route renders the shared shell and its topbar. Keep the product mark in shared app chrome. The page topbar contains the page title, an optional accessible info icon beside it, the main selectors, and any page-wide freshness label. Keep title typography and corresponding slot positions aligned across routes. Verify both UI-25 and UI-26 on every pull request against the canonical router inventory. See [Global topbar](#global-topbar).\
  **Why** — People can tell which page they are on and reach its controls even on a narrow phone.
- **UI-26 — Use meaningful icons and visible tab labels.** Choose one icon set per product. Lead page titles, section headings, navigation destinations, and menu items with a meaningful icon. Give each primary mobile tab a short visible label beside or below its icon that fits on one line at 390 CSS px. In the mobile tab bar, only the named More button for actual overflow may use an icon alone. See [Icons and labels](#icons-and-labels).\
  **Why** — Familiar shapes help people scan, and visible words make each destination clear.
- **UI-27 — Each block adds information.** Keep a block on an owner screen only if it tells the owner something they cannot already see on that screen. Show each metric once per view. Give empty and all-clear states one concise status line. When UI-09 calls for an unavailable value, put the status and its plain-language reason together on one line. On Ostrom Home, show the pending decision count in the inbox without repeating it in a summary card. When the inbox is empty, use “Nothing needs you” as its single status line.\
  **Why** — The owner can scan for new information on a phone without scrolling past repeated numbers or empty cards.
- **UI-28 — Modal bottom sheets lock background scroll and drag to dismiss.** Keep the page still while the sheet is open. Give users a visible grab handle and a downward drag that follows their finger. See [Modal bottom sheets](#modal-bottom-sheets).\
  **Why** — People can act on the sheet, dismiss it with one hand, and return to the same spot on the page.

- **UI-29 — Break down analytics metrics and keep filters on drill-in.** On every product analytics or stats view, let people break each metric down by its applicable dimensions, such as time, lane, model, harness, route, and host. Let them add a dimension to a chart and drill into a populated segment while keeping the active filter. Show only the signed delta in a visible comparison badge. Put the comparison period in the info panel, for example “vs same time yesterday.” Apply the [analytics browser check](../checks/ui/README.md#analytics-breakdowns-and-comparisons). Source: owner decision 3503, 2026-12-10.

- **UI-30 — All list and tab views of one collection use one item component.**\
  **Why** — People can scan the same fields in the same places when they switch views. See the [UI-30 product check](../checks/ui/README.md#collection-item-components).

### Global topbar

- **Shared layout within each app.** Every route uses its app's own shared shell, topbar, page header, and primary app navigation. Keep those components in the shared layout and pass each route's title, controls, and main content into it. Content sections may still have their own headings, contextual headers, and local navigation such as tabs. Apps choose their own components and appearance while using the same browser checks.
- **Order.** Keep Back where UI-01 requires it and the product mark in shared shell chrome. Keep desktop breadcrumbs in a consistent context position. In the page row, place the title, its optional info icon, and then the primary selectors. Match visible slot anchors within 1 CSS px on both axes at the same viewport, theme, and locale. Keep title and chrome anchors stable when optional items appear or the title wraps.
- **Phone layout.** Give the full title and required navigation space first. Let long titles wrap and keep primary selector labels readable at 360 and 390 CSS px. Keep the page within the viewport. Use the same sizing, spacing, radius, type, and theme treatment for comparable selectors. Keep phone hit areas at least 44 × 44 CSS px per UI-16.
- **Explanation and freshness.** Put the explanation behind one small, accessibly named info icon beside the title, or at the bottom of the page. Put page-wide “Updated …” text inline in the topbar. A separate freshness row above content takes space from the page. Keep metric-specific freshness next to its data and exact UTC in diagnostic tooltips per UI-20. Keep standalone About and other secondary actions with the content they affect.
- **Filter actions.** Offer Clear or Reset inside its associated filter control or menu only when that filter differs from default. Clearing restores that filter's default and makes the action disappear. Open selector disclosures from named controls and support Escape to dismiss them. Keep other secondary controls with the page content they affect.

### Icons and labels

- Use the same icon family, stroke or fill treatment, optical size, and gap for comparable items. Place an icon at the reading-order start of the label, or above a visible label in stacked tabs. Give each destination a clear symbol and name, including abbreviated destinations such as More.
- Use an icon when it identifies a destination, action, or section at a glance. Omit it for ordinary form labels, text already clear from its immediate context, or when it would repeat an adjacent mark or add decoration alone. Keep the three or four main destinations in the bar labeled when using overflow. Place secondary destinations behind a final More button with an accessible name in the current language. More can omit its visible label.
- Hide a decorative glyph beside a label from assistive technology and keep it out of the tab order. Give standalone icon buttons an accessible name that describes the action. Use text or an accessible name anywhere a glyph conveys state or meaning on its own.

The [shared browser checks](../checks/ui/README.md) exercise both rules. Run them in product pull requests against every application route at the required viewport and theme combinations. Derive the expected routes from the router inventory independently of the browser cases so a new, unchecked route fails the gate.

### Modal bottom sheets

- Apply UI-28 to mobile modal sheets anchored to the bottom edge. Desktop side drawers, centered dialogs, and persistent non-modal map sheets are outside its scope.
- Lock scrolling on both the root (`html`) and `body` while the sheet is open. Block backdrop wheel and touch scrolling, and keep overscroll at the top and bottom of the sheet from reaching the page. When the sheet closes, unlock the page and restore its exact scroll position. A fixed-body lock can hold the page at its prior offset on iOS.
- Put a visible, centered pill near the top edge inside a dedicated drag handle. Mark the handle with `data-ui-sheet-handle` or supply its selector to the check. Give the handle a generous touch target around the crisp pill.
- Track a downward drag live from the handle. A header or sheet body may also start the gesture when the scrollable content is at `scrollTop === 0`. Snap back after a short drag. Dismiss after a drag past the threshold or a fast downward flick. Give a tall sheet's internal scroll priority while `scrollTop > 0`.
- Keep the close button, Escape, and backdrop tap working. Respect `prefers-reduced-motion` for opening, closing, and snapping back.

Bind the [shared modal bottom sheet check](../checks/ui/README.md#modal-bottom-sheet-check) in the product browser gate for every mobile modal sheet.

### Viewer-local time check

1. Set the viewer timezone to `Asia/Shanghai` via browser emulation. Use the viewer setting if the app provides one. Fix the clock and the as-of instant at `2026-12-08T00:05:00Z` (Dec 8, 08:05 local) and load these UTC events through the normal data path.

   | Event timestamp (UTC) | Value | Shanghai calendar date and time |
   | --- | ---: | --- |
   | `2026-12-07T00:04:00Z` | 16 | Dec 7, 08:04 |
   | `2026-12-07T00:06:00Z` | 32 | Dec 7, 08:06 |
   | `2026-12-07T15:59:00Z` | 1 | Dec 7, 23:59 |
   | `2026-12-07T16:01:00Z` | 2 | Dec 8, 00:01 |
   | `2026-12-07T23:59:00Z` | 4 | Dec 8, 07:59 |
   | `2026-12-08T00:01:00Z` | 8 | Dec 8, 08:01 |

2. Verify the daily chart labels and totals and the Today and Yesterday ranges. Today is Dec 8 and totals 14. The full Dec 7 bin totals 49. The comparison with yesterday through 08:05 local uses a cutoff of `2026-12-07T00:05:00Z`, so its total is 16. The events around Shanghai midnight belong to different bins, and the events around UTC midnight share the Dec 8 bin.
3. Inspect the visible chart labels, event timestamps and as-of label. The as-of value displays Dec 8, 08:05 in the viewer’s locale. Ordinary timestamps omit `Z` and raw UTC values. An existing diagnostic tooltip for that instant still shows exact UTC (`2026-12-08T00:05:00Z` or its explicitly UTC equivalent). API and stored instants stay in UTC. A civil date-only value such as `2026-12-08` continues to mean Dec 8.
4. Repeat with the browser set to `America/Los_Angeles` and the viewer setting cleared. The same instant now displays Dec 7, 16:05 and Today is Dec 7 with a total of 15. The civil date-only value still means Dec 8. Where a viewer setting exists, reselect Shanghai with the browser still in Los Angeles and confirm the Shanghai results return.

### Public Bilingual (`zh`) Pattern

Use English as the default at `/...` with `<html lang="en-US">` and mirrored Chinese pages at `/zh/...` with `<html lang="zh-CN">`. Add bidirectional `hreflang="en"`, `hreflang="zh-Hans"`, and `hreflang="x-default"` links, and do not auto-redirect based on `Accept-Language`. Provide a native `English` / `中文` switch without flags: resolve the URL first, then use `localStorage` in `try/catch` as in UI-07. Place the switch in shared app chrome on desktop and in the app navigation menu on mobile at `≤ 720 px` per UI-02. Mark unavailable translations with a quiet plain or outline `English only` / `仅英文` label, never a filled badge, and set fallback items to `lang="en"`. Chinese pages use the shared `--onsager-font-sans` CJK fallbacks and `:lang(zh)` prose styling with `line-height: 1.7` at 390 px.

### Finding → Rule process

For every UX defect found by the owner, QA, a reviewer, or any lane, ship all three in the same batch.

- Update the applicable numbered rule or add one when needed. Give it a one-line **Why** grounded in mobile comfort.
- Add or extend an automated check that enforces the rule. Bind a shared check in each applicable product’s browser gate when the behavior is common across apps.
- Cite the rule ID in the PR.

Run the [owner-screen browser checks](../checks/ui/README.md#owner-screen-checks) for UI-05, UI-09, UI-14, UI-19, and page freshness under UI-25.

## 3. Why

### 3.1 Principles and references (short)

- **Visual hierarchy:** distinguish primary, secondary, and metadata levels with size, muted tone, and selective `400`/`500`/`600` weight—not uniform bold. ([Refactoring UI](https://refactoringui.com/); [Apple HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography); [Material 3 Typography](https://m3.material.io/styles/typography/overview))
- **Restraint / color:** neutral surfaces and hairline borders carry structure; reserve semantic color for genuine alerts or the single primary action, and keep appearance parity across themes. ([Vercel Geist](https://vercel.com/geist/introduction); [Linear UI redesign](https://linear.app/now/how-we-redesigned-the-linear-ui); [Stripe accessible color systems](https://stripe.com/blog/accessible-color-systems); [Apple HIG Color](https://developer.apple.com/design/human-interface-guidelines/color))
- **Consistency:** use one shape family per row/group, equal padding for equal controls, and a shared spacing scale across Ostrom, Semon, Kirzner, AWB, and artifacts. ([Apple HIG Layout](https://developer.apple.com/design/human-interface-guidelines/layout); [Material 3 Shape](https://m3.material.io/styles/shape/corner-radius-scale))
- **Optical balance:** use concentric nested radii, proportional button padding, aligned baselines, and tabular numerals. The formula, padding ratios, and numeric token defaults below are **Onsager house rules**, informed by Apple HIG, Material 3, Refactoring UI, Geist, Linear, and Stripe; they are not verbatim rules from Apple HIG Color. Magpie's calm light sidebar, single primary button, and plain-English 2-step onboarding; T3 Code's uniform thread status, hairline borders, and restrained dark/light surfaces; and Ostrom's PWA v2 patterns—quiet neutral cards, fine borders, compact Decision Inbox cards, and semantic light/dark theme tokens—are useful product references. ([Magpie](https://usemagpie.ai/); [Magpie source](https://github.com/yetone/magpie); [T3 Code](https://github.com/pingdotgg/t3code); [Ostrom](https://github.com/onsager-ai/ostrom/tree/dcb30ef2510e3aa59a22605a43429f10ed91bc1e))

### 3.2 Concrete rules (quick-reference tokens)

| Area | Rule |
| --- | --- |
| **Spacing** | Onsager house rule: a **4 px layout grid**, with **2 px increments for compact control padding**. Use `4, 8, 12, 16, 20, 24, 32 px` for layout spacing; compact `28–32 px` controls use `6×12 px`, default `36–40 px` controls use `8×16 px`, and touch/large `44 px` controls use `10×20 px`. Keep horizontal:vertical padding at `1.5:1–2:1`. Equal controls in a row share height and padding. Card padding (`16–20 px`) stays tighter than the outer section gap (`24–32 px`). |
| **Radius** | Default for new or updated controls: scale to element size. Compact badges/tags: `4–6 px`; inputs/buttons: `6–8 px`; cards/panels: `10–12 px`; modals/sheets: `12–16 px`. For concentric curves, **`inner = outer − padding`**. If `outer − padding` would become `≤ 0` or lose the intended curve, increase the outer radius or reduce the inset rather than overriding concentricity. Pills (`9999 px`) are only for single-line compact chips/status pills/small toggles `≤ 28 px` tall; never tall buttons `≥ 36 px`, multi-line actions, inputs, or cards. Groups use one shape family per row/segmented group, with outer-only radii at first/last items or separated items; never let `overflow: hidden` slice a child corner. Ostrom's live style in #882 is owner-accepted and needs no blanket radius rework; #883 is on hold. |
| **Typography** | Onsager house rule: body text and interactive controls `15–16 px` (15 px hard minimum); card titles `17–18 px` (`600` Semibold); section headings `20–22 px` (`600` Semibold); page titles `24–28 px` (`600` Semibold). Lanes with existing semantic typography tokens should map them to these minimums/steps rather than invent parallel scales. `400` Regular for body, descriptions, and table cells; `500` Medium for buttons, nav, and form labels; `600` Semibold only for titles, card headings, or primary KPI values (max **1–2 anchors per card**). Avoid `700`+ bold spam. Line height: `1.45–1.55` English prose; `1.65–1.75` Chinese prose (`--onsager-line-height-body-zh: 1.7`); `1.2–1.3` headings. Use `tabular-nums` for numbers, costs, and timestamps. |
| **Color** | Neutral surfaces and subtle `1 px` hairline borders provide structure. Semantic fills only for a primary action or an alert/status needing attention; max **1 primary filled CTA per view**. Passive tags, categories, and neutral counts use plain text or subtle outline/ghost treatment, never filled badge soup. WCAG 2.1 AA: **4.5:1** for normal text, **3:1** for large text (at least `18 pt` / `24 px`, or at least `14 pt` / `18.67 px` when bold) ([SC 1.4.3](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum)), and **3:1** against adjacent colors for visual information needed to identify UI controls and states ([SC 1.4.11](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast)). |
| **Density, alignment, light/dark parity** | Keep shared left alignment axes and align baselines on label/value rows. Use a fluid single column at `360–390 px` with no horizontal scroll and at most 2 cards/row at `728 px`. Use semantic theme tokens on every surface; visually inspect both light and dark themes. |

![Good and bad geometry, radius, buttons, and grouped controls](assets/ui-aesthetics-guidelines/geometry-and-radius.svg)

![Good and bad hierarchy, typography, and badge restraint](assets/ui-aesthetics-guidelines/hierarchy-and-badges.svg)

### 3.3 Pre-ship internal UI review checklist (12 yes/no checks)

| # | Check (must be Yes before shipping) | Fails when… |
| --- | --- | --- |
| 1 | Start with the live screen and fix imbalance inside its existing style. | An unrequested redesign replaces the current style. |
| 2 | Spacing follows a 4 px layout grid, with compact control padding in 2 px increments. | Spacing is arbitrary, inconsistent, or compact padding breaks the grid increments. |
| 3 | Equal controls share height and padding; horizontal:vertical is `1.5:1–2:1`. | Same-row controls have mismatched dimensions or lopsided padding. |
| 4 | For new or updated controls, radius follows the size-scaled defaults; existing live styles are assessed in context. | New or updated controls use radii without regard to element size. |
| 5 | For concentric curves, `inner = outer − padding`; if the result is `≤ 0` or loses the intended curve, increase outer radius or reduce the inset. | Nested curves pinch or do not stay concentric. |
| 6 | No `9999 px` pills appear on tall buttons (`≥ 36 px`), inputs, or cards. | A tall or large control has pill corners. |
| 7 | Each row/group uses one shape family and has no clipped corners. | Segmented/grouped controls clip child corners. |
| 8 | Bold/semibold is earned: ≤ 1–2 semibold anchors/card, regular `400` body. | Everything is bold or too many anchors compete. |
| 9 | Body/interactive text is `≥ 15 px`, English prose line-height `1.45–1.55`, Chinese prose `1.65–1.75` (`--onsager-line-height-body-zh: 1.7`), and metrics use `tabular-nums`. | Text is tiny, cramped, or metrics jitter. |
| 10 | Semantic fills serve only a primary CTA or active alert/status; ≤ 1 primary fill/view. | Filled badge soup competes with the action. |
| 11 | In both light and dark themes, verify WCAG 2.1 AA contrast: `≥ 4.5:1` normal text, `≥ 3:1` large text, and `≥ 3:1` UI controls/states against adjacent colors ([SC 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum); [SC 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast)). | Either theme misses any threshold or was not checked. |
| 12 | At `390 px` there is zero horizontal overflow; at `728 px`+ alignment is clean at 1–2 columns; matched before/after screenshots are attached for internal review and rollback. | Overflow, broken alignment, or missing matched evidence remains. |

### 3.4 Mobile comfort checks

Apply these checks at `360–390 px`, using the values in [`brand/tokens.css`](../brand/tokens.css) and [`brand/tokens.json`](../brand/tokens.json):

1. **Thumb reach:** primary navigation and frequent controls sit within comfortable one-handed reach. Bottom tabs meet UI-12 and UI-26, and their targets meet `--onsager-size-target: 44px`.
2. **Touch targets.** Apply UI-16 in the rendered layout. Standalone controls need an effective hit area of at least `44 × 44 CSS px`. A rounded control whose box meets that minimum passes when the uncovered corners hit background. If a neighboring control receives the tap at one of those corners, the check fails. Probe edges and suspected overlaps in the relevant scroll and open states. Exclude areas lost to clipping, sticky chrome, other overlapping elements, or gaps between wrapped fragments. Use the rendered role and surrounding prose for classification. An `<a>`, `<p>` or `<li>` tag or a CSS `display` value alone cannot establish the exemption. Verify visibility, keyboard activation and visible focus for all controls, and check that inline prose links wrap within the text and remain readable.
3. **Phone type roles:** body text uses `--onsager-font-size-body: 1rem` (16 px); interactive controls use at least `--onsager-font-size-control: 0.9375rem` (15 px). Form inputs use at least 16 px to prevent iOS focus zoom. Keep a clear heading hierarchy without silent clipping or broken short counts such as `+5`.
4. **Zero sideways scrolling:** use a fluid single column at 360–390 px with no horizontal document or control overflow.
5. **Space for content:** use a compact mobile topbar for the title and primary selectors, and place secondary actions with the content they affect.
6. **Fast visible response:** show immediate visual feedback on tap, open, and submit; keep loading or status visible during waits. Layer navigation and topbar pickers above open panels and bottom tabs so nothing blocks them.
7. **Modal bottom sheets.** Apply UI-28 to keep the page still, give the sheet a grab handle, and restore the page position on dismissal.

The `44 × 44 CSS px` standalone minimum is the Onsager standard. The prose exception follows the inline exceptions in WCAG [2.5.5 Target Size (Enhanced), Level AAA](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html) and [2.5.8 Target Size (Minimum), Level AA](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). The Level AA criterion has its own `24 × 24 CSS px` minimum and exceptions.

### 3.5 Review and shipping process

1. **Choose the path:** direction work (new screen, redesign, or unclear direction) starts with an interactive mockup; get owner agreement on direction before implementation. Polish within a settled direction gets no mockup.
2. **Review polish internally:** capture matched before/after phone/desktop and light/dark screenshots; pass all 12 checks and independent review, with CI green and a recorded rollback step before shipping.
3. **Ship and review:** ship polish in small PRs to live after those gates. The owner reviews polish on their device after it ships; feedback becomes the next PR.
4. **Preserve and apply the style:** use the size-scaled radius rule as the default for new or updated controls. Ostrom's live style in #882 is owner-accepted and does not need blanket radius rework; #883 is on hold. Other spacing, weight, and badge work stays within existing product styles.
5. **Single cross-lane source of truth:** publish this brief in `onsager-ai/hayek` and mirror a clean copy to `onsager-ai/onsager/docs/ui-aesthetics-guidelines.md`, linked from the org hub README, for Ostrom, Semon, Kirzner, AWB, and artifact templates.

## 4. What it means for us

- **Ostrom:** its live style in #882 is owner-accepted; apply size-scaled radii by default to new or updated controls, with no blanket radius rework. #883 is on hold.
- **Semon:** align metric tables, use `tabular-nums`, and quiet passive tags.
- **Kirzner:** balance card spacing, corners, and primary CTAs.
- **AWB pages and inline HTML/SVG artifacts:** share the 15 px minimum, geometry/color tokens, and light/dark parity rules.
- **`onsager-ai/onsager` org hub:** host the discovery copy linked from its README.

## 5. Proposals and tradeoffs

1. **[Proposal]** Adopt these guidelines as Onsager's cross-lane UI standard and mirror them to `onsager-ai/onsager/docs/ui-aesthetics-guidelines.md` (linked from the org hub README). **Tradeoff:** one shared baseline limits local variation; exceptions need to be explicit. **Worker runs:** 1. **Wall-clock:** 2 hours. **Wait:** one review cycle for owner decision.
2. **[Proposal]** Enforce the 12-item yes/no checklist and matched before/after screenshots (light + dark, phone + desktop) as internal review and rollback evidence on UI PRs across Ostrom, Semon, Kirzner, and AWB. Direction work starts with an interactive mockup; polish gets no mockup, ships in small PRs after CI, independent review, the screenshot gate, and a recorded rollback step, then the owner reviews on their device. **Tradeoff:** adds capture/review time to each UI PR. **Worker runs:** 1 per UI PR. **Wall-clock:** 1 hour per PR. **Wait:** one review cycle per PR.
3. **[Proposal]** Run one bounded Ostrom polish pass within its owner-accepted live style (#882); #883 remains on hold. Apply size-scaled radii by default to new or updated controls, without blanket radius rework; address only measured padding, tall-pill, bold, and filled-badge issues. Use internal before/after screenshots for the 12-check gate and recorded rollback step, ship in a small PR after CI and independent review, then have the owner review on their device. **Tradeoff:** improvements stay limited to observed imbalance; broader redesign ideas wait. **Worker runs:** 1. **Wall-clock:** 4 hours. **Wait:** one review cycle per PR.

## 6. Sources

**Pinned internal revisions:** [onsager-ai/ostrom `dcb30ef2510e3aa59a22605a43429f10ed91bc1e`](https://github.com/onsager-ai/ostrom/tree/dcb30ef2510e3aa59a22605a43429f10ed91bc1e); [onsager-ai/onsager `23016376a54a407c446ffb81dac13d1171178760`](https://github.com/onsager-ai/onsager/tree/23016376a54a407c446ffb81dac13d1171178760); [onsager-ai/hayek `8bb2c0d9bc53a39d54464f582ba13a2b4dc615a4`](https://github.com/onsager-ai/hayek/tree/8bb2c0d9bc53a39d54464f582ba13a2b4dc615a4).
