# Shared UI browser checks

Run the fixtures with Node 24 and Playwright.

```sh
cd checks/ui
npm ci
npx playwright install --with-deps chromium webkit
npm test
```

GitHub Actions runs the same command on every pull request in this repository. The suite tests passing shells at 360, 390, and 1280 px in light and dark with Chromium and WebKit. It also asserts that the checks reject individual changes for clipped titles and filter labels, shifted titles, a missing brand, competing action styles, freshness inside the bar, a missing folded control, route-owned shell, topbar, page header, or navigation, and missing shared components, a 2 CSS px slot shift, a new route without a matching journey, missing tab labels, and missing, misplaced, exposed, or mixed-family glyphs.

## Use in a product

UI-25 applies to every route in the application shell. UI-26 also applies to page titles, section headings, navigation items, menu items, and mobile tabs outside that shell.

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
- Call `assertIcons(items, { set })` with the chosen icon family key and locators for the headings, navigation destinations, and opened menu items in the journey. Use `{ set, tabs: true }` for the visible mobile tab links. Select these items by role within the corresponding regions so a missing icon marker cannot quietly remove an item from coverage.

The checks use DOM state, rendered styles, and geometry. They verify the declared brand and icon family keys. Reviewers still assess whether the artwork matches those keys, whether each glyph suits its label, whether an omission is justified, and whether the chosen inline controls have the right priority. Product journeys verify what each control does after selection.
