# Shared UI browser checks

Run the fixtures with Node 24 and Playwright.

```sh
cd checks/ui
npm ci
npx playwright install --with-deps chromium webkit
npm test
```

GitHub Actions runs the same command on every pull request in this repository. The suite tests passing shells at 360, 390, and 1280 px in light and dark with Chromium and WebKit. It also asserts that the checks reject individual changes for clipped titles and filter labels, shifted titles, a missing brand, competing action styles, freshness inside the bar, a missing folded control, route-owned shell, topbar, page header, or navigation, and missing shared components, a 2 CSS px slot shift, a new route without a matching journey, missing tab labels, and missing, misplaced, exposed, or mixed-family glyphs. At 390 CSS px in both themes and engines, the fixtures also exercise native zero and synthetic 0 and 34 CSS px insets, missing or doubled insets, blank space below the controls or their content, and genuine versus false More overflow.

## Use in a product

UI-12 applies to phone bottom bars. UI-25 applies to every route in the application shell. UI-26 also applies to page titles, section headings, navigation items, menu items, and mobile tabs outside that shell.

Import [shared.mjs](shared.mjs) from a checkout pinned to a reviewed commit. The module accepts the product's existing Playwright `Page` and `Locator` objects. Add the selectors below to shared components and exercise populated routes through the product's browser gate.

| Markup | Where |
| --- | --- |
| `data-ui-shell` | The app's single shared shell wrapping the banner, primary navigation, and main route outlet |
| `data-ui-topbar` | The single topbar row inside or on the shell banner |
| `data-ui-page-header` | The shared page header outside the main outlet. It can coincide with the topbar or its title slot. |
| `data-ui-navigation` | The app's shared primary navigation outside the main outlet. One navigation is visible per viewport. |
| `data-ui-topbar-slot="back\|brand\|title\|controls\|overflow"` | The visible slots in reading order. The controls slot contains the inline buttons and links. The overflow slot is the trigger button. |
| `data-ui-brand="…"` | The brand slot, with the same product mark key across routes |
| `data-ui-action="primary\|secondary"` | Inline actions. Use the product's shared style for each variant. |
| `data-ui-topbar-overflow` | The disclosure panel with an ID referenced by the trigger's `aria-controls` |
| `data-ui-freshness` | Freshness text next to the data or in the page status area |
| `data-ui-label` | The element wrapping the visible words of a checked title, inline action, folded control, heading, or navigation item |
| `data-ui-icon="…"` | The decorative glyph, with a key identifying the product's chosen icon family and `aria-hidden="true"` |
| `data-ui-icon-omit="…"` | On a checked item whose icon would add no information. Give the reason. Mobile tabs always require their icons. |

### Ostrom

Call the helpers from [`scripts/pwa-gate/journeys.mjs`](https://github.com/onsager-ai/ostrom/blob/main/scripts/pwa-gate/journeys.mjs) inside the existing `pwa-gate` Playwright contexts and run `bash scripts/pwa-gate/run.sh` with that gate's usual prerequisites. Pin the shared checkout in the gate and run it on every Ostrom pull request. Use real seeded routes for both themes at 360 and 390 px and desktop at 1280 px. The shared repository's fixture workflow runs independently of Ostrom's product gate.

- Call `assertSharedShell(page, { chromeSelectors })` on every route. It requires the app's shared shell, banner, topbar, page header, primary navigation, and main outlet. It rejects app-chrome markers, banners, direct-child headers, and the supplied app-specific CSS selectors inside the main outlet. Choose selectors that identify the app's page-level chrome. Nested content headers and local tab navigation are valid. Check the product renderer for source ownership because arbitrary markup can mimic shared components in the DOM.
- Read canonical route IDs from the product router's own registration or exported inventory. Keep them independent of the journey cases. For parameterized routes, map a seeded real URL to each registered pattern ID. For each viewport and theme, record each route only after running both rules, and call `assertRouteCoverage(canonicalRouteIds, checkedRouteIds)`. Let missing routes, navigation errors, and rule violations fail the product PR.

- Call `assertTopbar(page, { brand, back, folded })` for each shared-shell route after it renders. Pass the chosen product mark key, whether Back should be visible for this route and width, and the expected `{ role, name }` entries for controls folded into overflow. For example, Analytics on phone should exercise its actual filter, time range, and About entries, plus Reset in a state with non-default selections if Reset is folded. Pass the expected entries from the journey, using the actual names in that locale.
- Compare each topbar result to the other routes at the same viewport, theme, and locale with `assertTopbarAlignment(reference, current)`. This catches alignment drift such as a title offset on Pending and compares the rendered styling of same-variant actions. Optional slots are compared wherever both routes render them.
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
