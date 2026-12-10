# Shared UI browser checks

Run the fixtures with Node 24, Playwright, and Duhem v0.9.8 on `PATH`.

```sh
cd checks/ui
npm ci
npx playwright install --with-deps chromium webkit
duhem browser install --with-deps
duhem validate duhem/ui-25.vd.yml
npm test
```

GitHub Actions runs the fixtures in Chromium and WebKit. Cases cover 360, 390, and 1280 CSS px in light and dark. The UI-25 controls cover clipped labels, shifted slots, missing shared components, an About title, a named title icon, standalone About and localized Clear actions, nested portaled menus, and filter default, changed, and cleared states. UI-12 and UI-26 retain the simulated inset, primary tab label, icon, overflow, and route coverage controls.

## Use in a product

UI-12 applies to phone bottom bars. UI-25 applies to every route in the application shell. UI-26 also applies to page titles, section headings, navigation items, menu items, and mobile tabs outside that shell. UI-28 applies to mobile modal bottom sheets.

Import [shared.mjs](shared.mjs) from a checkout pinned to a reviewed commit. The module accepts the product's existing Playwright `Page` and `Locator` objects. Add the selectors below to shared components and exercise populated routes through the product's browser gate.

| Markup | Where |
| --- | --- |
| `data-ui-shell` | The app's single shared shell wrapping the banner, primary navigation, and main route outlet |
| `data-ui-topbar` | The single topbar row inside or on the shell banner |
| `data-ui-page-header` | The shared page header outside the main outlet. It can coincide with the topbar or its title slot. |
| `data-ui-navigation` | The app's shared primary navigation outside the main outlet. One navigation is visible per viewport. |
| `data-ui-topbar-slot="back\|brand\|title\|info\|controls"` | Back and brand belong to the shell. The visible page slots hold the title, optional named info icon, and primary selectors in reading order. |
| `data-ui-brand="…"` | The brand slot, with the same product mark key across routes |
| `data-ui-topbar-selector` | A named primary selection control within the controls slot. Disclosures use `aria-expanded` and `aria-controls` to reference the panel by ID, including portaled panels. |
| `data-ui-topbar-filter` | Add to the selector that owns a filter when its menu offers Clear/Reset. |
| `data-ui-filter-clear` | The named Clear/Reset action inside its owning filter menu. |
| `data-ui-topbar-choice` | A selectable option in a panel opened by a primary selector. Add it to the option itself, including submenu triggers. |
| `data-ui-freshness` | Use `data-ui-freshness="page"` for the page-wide label inside the topbar. Keep metric freshness next to the metric. |
| `data-ui-label` | The element wrapping the visible words of a checked title, selector, heading, or navigation item |
| `data-ui-icon="…"` | The decorative glyph, with a key identifying the product's chosen icon family and `aria-hidden="true"` |
| `data-ui-icon-omit="…"` | On a checked item whose icon would add no information. Give the reason. Mobile tabs always require their icons. |

### Owner-screen checks

Use the same imports and browser gate for owner-facing routes. The shared fixture suite exercises good states and deliberate regressions in Chromium and WebKit. Product coverage comes from binding the helpers to actual routes, requests and rendered elements.

| Rule | Helper | Product inputs |
| --- | --- | --- |
| UI-05 | `assertStatusIcon(page, options)` | Start with the neutral fixture. Bind the status region and a selector for its actual warning glyph. Supply the expected attention message and a `showAttention` action that loads that state. Set `neutralMessage` for localized views. |
| UI-09 | `assertRefreshKeepsValue(page, options)` | Bind CSS selectors for the value, stale label and unavailable label. Supply different expected `firstValue` and `recoveredValue` strings and their `initialReply` and `recoveryReply` response options. Bind `load` to a fresh navigation with no saved value and `refresh` to the app's ordinary refresh action. The helper holds the matching requests, delivers a 503 for each failure case, and observes DOM changes and painted frames. Run on a disposable page. |
| UI-14 | `assertRefreshProgress(page, options)` | Start on an idle, populated screen. Bind `progress` to the element that paints the line and `first` and `second` to the requests in start order. Each target supplies `reply` and a `settled(request)` callback that confirms the response took effect, or that a superseded response left the current screen intact. The callback receives the exact held browser request. Run both `completionOrder` values (`older-first` by default and `newer-first`) from fresh screens. The default `edge: 'top'` accepts the viewport or topbar upper edge. Use `edge: 'topbar-bottom'` for a line aligned inside the topbar's lower edge. Run in both motion modes when the app animates the line. |
| UI-19 | `assertOwnerContent(page, options)` | Seed unique overflow text, an internal ID and a file reference in an agent announcement through the product fixture. Pass the exact seeded substrings as `sentinels`, the public plain `title`, and a locator `announcements` that covers the announcement wherever it renders. The helper checks visible text, accessible content including `aria-describedby` references, `title` attributes, and the collapsed presentation. Avoid generic strings that may occur in ordinary owner text. |
| UI-25 | `assertTopbarFreshness(page, options)` | Start on a populated route that has page-wide freshness. The defaults use the shared topbar title and freshness markers. Where a product already has stable selectors, supply `titleSelector` and `freshnessSelector`. Bind `content` to the start of substantive content if it differs from `main`, and `updatedText` to the label matcher if needed. Metric timestamps within content and UTC diagnostic tooltips are outside the page-wide placement check. |

For the two refresh checks each request target is `{ url, start }`. Use an exact URL or Playwright URL matcher for the data request. `start` triggers the real UI action and must return while the response is held. Use a context with service workers blocked if they would otherwise intercept that fixture request. The response options have the same shape as Playwright's `route.fulfill`. Bind expected data and the settled signal from independently known fixture responses.

### Information in rendered blocks

Import [block-information.mjs](block-information.mjs) at a reviewed commit. Call `checkBlockInformation(page, { states, metrics })` after the product route and its data are ready. The result records the route, viewport, observed blocks, and findings. A gate must fail when findings are present.

- A state binding supplies `id`, a Playwright `selector` that matches the entire rendered status-only block, a `state` of `empty`, `ok`, or `unavailable`, and a compact-row `maxHeight` in CSS px. Select known state presentations and leave blocks with useful data or a next action outside the selector. Use the optional `fullCard` CSS selector when card markup itself identifies a card. Unavailable states bind a relative `reason` selector for visible text that explains the cause, or a regular expression for the explanatory phrase when the status and its cause share one text node.
- A metric binding supplies `key` and one `selector` covering all presentations of the same measure, scope and time window on that view. Use a separate binding for another period, population or unit. Duplicate findings point to both rendered locations even when their formats differ. The check ignores hidden copies.
- Use `required: true` when the candidate fixture must render a matching state or metric. Bind the settled route separately so loading shells cannot pass. Exercise each expected state with seeded data or the gate’s normal release fixture.

A product Duhem VD can call a product-owned Node command with `cli/invoke`. The command can call `runBlockInformation(browserType, cases)` with the installed Playwright engine and cases containing `url`, `ready`, `viewport`, `colorScheme`, and the bindings above. It emits JSON observations on stdout and exits 1 when any view has findings. Assert that its exit code is zero and retain the action outputs in the ordinary Duhem evidence.

### Modal bottom sheet check

Import [bottom-sheet.mjs](bottom-sheet.mjs) at a reviewed commit. The file has no runtime imports and can be fetched individually and verified against its pinned SHA-256. Bind each mobile modal sheet to its normal opener in the product's Playwright gate. Use a settled page with the sheet initially closed and keep the opener reachable after the checker scrolls the background.

```js
import { assertModalBottomSheet } from './bottom-sheet.mjs';

await assertModalBottomSheet(page, {
  name: 'Filters',
  sheet: page.getByRole('dialog', { name: 'Filters', includeHidden: true }),
  open: () => page.getByRole('button', { name: 'Open filters' }).click(),
  close: () => page.getByRole('button', { name: 'Close filters' }).click(),
});
```

`assertModalBottomSheet(page, options)` returns `{ metrics }` and throws with the sheet name and finding codes on failure. `checkModalBottomSheet(page, options)` returns `{ pass, findings, metrics }` for callers that collect evidence before asserting the verdict. Findings include the probe and observed values when available.

For tall sheets, a downward drag over a scrolled content area must keep the sheet stationary; movement reports `internal-scroll-translated-sheet`, while dismissal reports `internal-scroll-dismissed-sheet`.

- Mark the actual interactive element with `data-ui-sheet-handle`. It can paint the pill itself or contain a colored pill element or pseudo-element. The default selector also recognizes `data-sheet-grabber`, `.sheet-handle`, and `.sheet-grabber`. Pass `handle` to override the selector. Pass `scrollBody` if automatic detection would pick the wrong scrollable area. Strings for both options are relative to the sheet. The `sheet`, `handle`, `scrollBody`, and `backgroundScrollTarget` options accept a selector or Playwright Locator.
- The checker uses `document.scrollingElement` by default. Pass `backgroundScrollTarget` for a scrollable app shell. When the page has less than 160 CSS px of scroll range, the checker temporarily adds a spacer and records `backgroundSpacerInjected`. Use `ensureScrollableBackground: false` when the fixture provides its own scroll range. The checker removes the spacer and restores the starting scroll offset during cleanup. Supply `close` when cleanup needs a product action other than Escape.
- Use the default 28 CSS px short drag unless the component requires an explicit `snapBackDistancePx`. The check drags past the expected dismissal threshold of 140 CSS px or 48% of the sheet height, whichever is greater. Set `dismissDistancePx` to the product's threshold where it differs. Both gestures are clamped to the available space. `checkInternalScroll` defaults to true and tests that a downward drag keeps a tall, already scrolled sheet open.
- Run Chromium and WebKit at phone widths such as 360 and 390 CSS px. The checker uses browser wheel input and pointer drags. Mobile WebKit disables Playwright wheel input, so the checker dispatches a wheel event and exercises the eligible scroll chain there. The metrics record this as `simulatedWheel`. It dispatches Touch Events for app handlers and checks the eligible scroll chain for an uncanceled touch pan. These touch probes model scroll eligibility and leave physical phone gesture and overscroll behavior for device checks. Cover the product's close button, Escape, backdrop tap, and reduced-motion behavior in its journeys.

### Analytics breakdowns and comparisons

Import [analytics.mjs](analytics.mjs) at a reviewed commit and call
`assertAnalyticsBreakdowns(page, { inventory, routes })` with the product's
Playwright page, populated release fixture, and a non-default active filter.
The [shared fixtures](analytics.test.mjs) exercise the checker in Chromium and
WebKit. Product coverage comes from running it against the product candidate.

- Build `inventory` from the product's route and metric definitions and known
  fixture state. Its shape is `{ routeId: { chartId: { dimensions, comparisons } } }`.
  List each applicable dimension and expected visible comparison ID. Use
  `comparisons: []` for charts without comparisons.
- Each entry in `routes` supplies an absolute candidate `url`, a route-specific
  `ready` CSS selector for the populated view, a broad `charts` selector that
  discovers every chart, and `bindings` keyed by chart ID. The checker reopens
  the route between journeys. An optional `prepare(page)` uses ordinary UI
  actions to restore the initial chart layout and filter when needed.
- Each chart binding supplies a chart `selector`, a relative `populated`
  selector for the rendered metric value and its known `expectedValue`,
  a broad relative `badges` selector, and `dimensions` and `comparisons` maps
  keyed by the IDs in the inventory.

For each dimension, bind the real control and the data it renders.

```js
const modelBreakdown = {
  add: async (page, chart) => {
    await chart.getByRole('button', { name: 'Add breakdown' }).click();
    await page.getByRole('menuitem', { name: 'Model', exact: true }).click();
  },
  added: '[data-breakdown="model"]',
  dimension: 'h3',
  dimensionLabel: 'Model',
  segment: 'button[data-segment="orchid"]',
  segmentLabel: 'Orchid',
  segmentValue: '[data-segment-value="orchid"]',
  expectedValue: '7',
  detail: '[role="dialog"]',
  detailLabel: 'h2',
  detailValue: '[data-detail-value]',
  expectedDetailValue: '3',
  filter: {
    key: 'Range', value: 'Today',
    before: { key: '#range-label', value: '#selected-range' },
    after: { key: '[data-filter-label]', value: '[data-filter-value]' },
  },
};
```

The `added` group is relative to the chart. The checker reads its dimension
label, clickable segment, and populated value after the interaction. The
detail heading identifies the segment. Each dimension requires a `detailValue`
selector relative to the newly opened detail and a nonempty
`expectedDetailValue` string derived from the fixture for that segment under
the active filter. Bind the selector to a rendered data value that would
differ if the drill ignored the filter. The `before` filter selectors are
page-wide, and the `after` selectors are relative to the newly opened detail.
Use `keyAttribute`, `valueAttribute`, or `segmentLabelAttribute` when a control
exposes its key, value, or label as an attribute.

A comparison binding supplies the whole badge's relative `selector`, the
expected signed `delta`, an `openInfo(page, chart)` action, the `info` panel
selector, its relative `periodSelector`, and the expected `period` text.
For a textual unit such as `+2 pp`, supply `unit: 'pp'` and `delta: '+2 pp'`.

The helper returns the observed segment and drill values, comparison text,
and filter pairs.
For Duhem v0.9.8, the product-owned Node adapter opens its ordinary Playwright
context, calls the helper, writes the observations as a single JSON array on
stdout, and exits nonzero on failure. Close the browser in a `finally` block.
Use a step named `analytics` with `cli/invoke` and the command
`[node, qa/analytics-adapter.mjs]` in the product's UI-29 check. Run the VD
from the product root against the populated candidate. Assert
`$steps.analytics.outputs.exit_code == 0` and match
`$steps.analytics.outputs.stdout` against `^\[\{"route":"[^"]+"` to require
nonempty browser evidence. Duhem captures stdout in the run evidence.

### Ostrom

Call the helpers from [`scripts/pwa-gate/journeys.mjs`](https://github.com/onsager-ai/ostrom/blob/main/scripts/pwa-gate/journeys.mjs) inside the existing `pwa-gate` Playwright contexts and run `bash scripts/pwa-gate/run.sh` with that gate's usual prerequisites. Pin the shared checkout in the gate and run it on every Ostrom pull request. Use real seeded routes for both themes at 360 and 390 px and desktop at 1280 px. The shared repository's fixture workflow runs independently of Ostrom's product gate.

- Call `assertSharedShell(page, { chromeSelectors })` on every route. It requires the app's shared shell, banner, topbar, page header, primary navigation, and main outlet. It rejects app-chrome markers, banners, direct-child headers, and the supplied app-specific CSS selectors inside the main outlet. Choose selectors that identify the app's page-level chrome. Nested content headers and local tab navigation are valid. Check the product renderer for source ownership because arbitrary markup can mimic shared components in the DOM.
- Read canonical route IDs from the product router's own registration or exported inventory. Keep them independent of the journey cases. For parameterized routes, map a seeded real URL to each registered pattern ID. For each viewport and theme, record each route only after running both rules, and call `assertRouteCoverage(canonicalRouteIds, checkedRouteIds)`. Let missing routes, navigation errors, and rule violations fail the product PR.

- Run [the shared UI-25 VD](duhem/ui-25.vd.yml) with Duhem v0.9.8 against the populated preview. Supply `pages` records with `url`, `ready`, `width`, and `height`. Supply `filters` records for the same route and viewport with a `trigger`, its `menu`, a `change` option, a `clear` action, and `default_selection` and `changed_selection` locators. The last four selectors are relative to the menu. For example, bind the Analytics range menu at 390 CSS px with its 7d and Today items and the associated Clear action. Match the selected state as well as the item name, and bind a changed filter on each relevant Analytics tab.
- Run `assertTopbarContents(page)` for each rendered route. It checks actual interactive roles and accessible names in the row and opens named selector disclosures, including nested and portaled menus. Reset and Clear are allowed in the owning filter, with the VD covering when they appear. To diagnose existing markup, pass a locator with `{ bar }`. Supply `resetAliases` as a regular expression for additional localized names in the app and retain other names the app supports.
- Separately call `assertTopbar(page, { brand, back })` after each route renders. Compare its result with other routes using `assertTopbarAlignment(reference, current)` at matched viewport, theme, and locale. This checks rendered layout and styling. The shell's Back and brand slots are exempt from the page-control inventory.
- Call `assertIcons(items, { set })` with the icon family and locators for headings, ordinary navigation destinations, and opened menu items. Call `assertMobileTabs(tabs, { set, overflow })` for all visible bottom-bar controls at phone widths, including More when present. Select items by role within the corresponding region so missing markers fail. Supply `overflow: { trigger, panel, name }` with the More button locator, controlled panel locator, and localized accessible name. The helper opens More, checks for a named secondary destination, and closes it with Escape. More must contain a destination beyond those already in the bar.
- Call `assertBottomBarClearance(bar, { controlSelector, normalPadding, controlPadding, simulatedInset })` on the visible bottom bar with the CSS selector for its controls and the [spacing inputs below](#bottom-bar-release-check). For a synthetic Ostrom replay set `:root { --tabbar-inset: 34px !important; }` before measuring, pass `simulatedInset: 34`, and remove the injected style afterward. Also run without the override or `simulatedInset` to exercise unmodified browser CSS.

### Bottom bar release check

Before measuring, record the product's normal bottom padding and the intended extra clearance between the control bottom and the lowest visible icon or label. Use values from the design, independent of the observed gap. For example, Ostrom's labeled bar uses 4 CSS px for each. A zero-inset bar uses just that normal spacing. Inset values supplied by the test always use CSS px.

The helper reads the browser inset from a separate element using `env(safe-area-inset-bottom, 0px)`. It measures the fixed bar edge against the viewport bottom, the computed bottom padding, and the gaps from the lowest control and its lowest rendered text or glyph to the bar's outer bottom edge. Padding and control gap must each equal the full inset plus normal bottom padding. The content gap includes the additional designed clearance inside the controls. All bounds allow ±2 CSS px for subpixel layout and cross-engine text rounding. This catches a spare row, extra control padding, or a second inset even when the bar's computed padding is correct.

For the browser release evidence, replay the candidate at 390 CSS px in WebKit in light and dark. Record the candidate SHA, viewport and theme, the native `env()` reading, the separate injected 34 CSS px value and the injection mechanism, computed padding, both rendered gaps, viewport gap, and the UI-26 verdict. At an inset of 34 CSS px and normal padding of 4 CSS px, both padding and control gap must be 38 CSS px within tolerance. Confirm `html`, `body`, and the app shell do not shift the fixed bar or apply a second inset to the visible gap. Content bottom padding and scroll padding can reserve scrolling space above the fixed bar. Keep the full inset in the default candidate.

Desktop or CI WebKit can verify this CSS response and the rendered layout at the tested width. Mobile emulation does not reproduce a physical iPhone's Home Screen installation, OS-reported standalone inset, home-indicator gesture region, or how iOS composes the app with system UI. If no physical iPhone is available to the team, passing replay on the product candidate is sufficient for promotion. Record the installed result as **pending owner look** and use the owner's normal installed-app use after release for the device check. Fixtures alone do not qualify. If the owner still sees an excessive gap, re-gate the adjusted candidate under the agreed change to the spacing requirement.

When a physical iPhone is available for a measured check:

1. Install the exact candidate using Safari's Add to Home Screen. Close Safari and open the app from its Home Screen icon. Use a Home Indicator model at normal zoom. Confirm `navigator.standalone === true` or `matchMedia('(display-mode: standalone)').matches` in Safari Web Inspector.
2. On a populated route with the full bar, close any sheet or keyboard. In Web Inspector, use the body of the exported `measureBottomBar` function from the pinned [checker](shared.mjs) as a console function, omitting `export`. Call it with the bar element and its real control selector. Record the model, iOS version, candidate SHA, route, orientation, theme, and measured viewport gap, OS inset, computed padding, control gap, and content gap in CSS px. Use the browser probe without any injected style.
3. On a home-indicator device with a positive inset, apply the same bounds using the measured OS inset rather than a presumed 34 CSS px. Inspect light and dark in portrait and any supported landscape layout. Check that the primary labels remain visible, More opens the secondary menu, the last page content scrolls above the bar, and tabs are reachable without colliding with the home gesture. Record a device pass only when measured and visual checks pass.

The checks use DOM state, rendered styles, and geometry. They verify the declared brand and icon family keys. Reviewers still assess whether the artwork matches those keys, whether each glyph suits its label, whether an omission is justified, and whether the chosen inline controls have the right priority. Product journeys verify what each control does after selection.

### Collection item components

UI-30 uses the product's browser gate. Verify the item structure on the default list, on other pages where the list is paginated, and in each populated tab. Check that switching tabs and returning to the list preserves the expected page. Review the source render paths to confirm that they call the same item component. Different source components can produce equivalent markup.

The blog's [Duhem Site Gate](https://github.com/tikazyq/marvinzhang.dev/actions/workflows/duhem-site-gate.yml) runs the `en-blog-desktop` and `zh-blog-mobile` checks in `qa/marvinzhang-site-gate.vd.yml`. Its UI-30 coverage in [blog PR #217](https://github.com/tikazyq/marvinzhang.dev/pull/217) checks the first All card's fields and the absence of alternate article markup on the initial list. It checks a compact item in each category, the paginated All list's item count and order across the page boundary, and the URL on return to All. Those observations establish the rendered structure at the tested points. Source review traces All and the categories to the same `BlogPostCard` call.

## Verification Definitions for the browser primitives

A consumer registers complete files from the pinned pack under `verifications:`
in its Duhem manifest. The consumer supplies routes, ready selectors and
independently chosen design expectations. An app-specific definition can cite the
same UI rule in its criterion without importing part of a shared definition.

| Definition | Bindings | Evidence |
| --- | --- | --- |
| [UI-25 row and filter lifecycle](duhem/ui-25.vd.yml) | `pages` and `filters` | Marked title and retired slots, and the filter's default → changed → cleared behavior. |
| [UI-25 title geometry](duhem/ui-25-title-geometry.vd.yml) | `ui.topbars` | The rendered marked title has nonempty text and is fully visible at each bound viewport and theme. |
| [UI-12 bottom bar](duhem/ui-12-bottom-bar.vd.yml) | `ui.bottom_bars` and explicit native and synthetic inset and gap expectations | Measures the bar edge, padding, a bound control and a rendered label in native and synthetic layout. |
| [UI-26 mobile tabs](duhem/ui-26-mobile-tabs.vd.yml) | `ui.primary_tabs`, `ui.icon_family`, `ui.more_menus` and `ui.secondary_href` | Single-line visible labels and decorative icon markers on bound primary controls at 390 px, plus the More disclosure and a bound secondary destination. |

The three browser-primitive definitions use rendered text geometry and safe-area
measurement. With the Duhem v0.9.8 binary and its matching sidecar installed, use
`DUHEM_UI_CANDIDATE=/path/to/duhem DUHEM_SIDECAR_DIR=/path/to/sidecar npm test`
to include the additional Chromium and WebKit fixture comparisons.

Keep the existing route inventory comparison and shared Playwright checks in the
consumer gate. The staged definitions observe specific bindings. The existing
checks still cover the full bar's lowest control and icon or text, slot and style
alignment, additional headings and menus, accessible names, and every scheduled
and rendered route. The synthetic inset replay also leaves the installed-iPhone
check described above in place.
