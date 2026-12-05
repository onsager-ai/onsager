# Brand tokens

The monochrome mark uses an integer 32 × 32 grid with a 10 × 10 central square motif. Use `currentColor` for the fill and apply the mark color role.

## Use the UI tokens

[CSS custom properties](tokens.css) and [JSON role values](tokens.json) carry the same values. In JSON, combine `shared` with `light` or `dark` and prefix each role with `--onsager-` when writing CSS. These are proposed shared defaults. Adopt them by role when updating an individual product.

The [UI aesthetics guidelines](../docs/ui-aesthetics-guidelines.md#2-answer) open with the owner's mobile comfort principle: “The general guidelines should be to let users feel comfortable when using mobile apps.”

### Simplified Chinese prose

`--onsager-font-sans` uses system font fallbacks for Simplified Chinese and adds no webfont payload. For Chinese prose, apply the token within prose containers: `:where(.prose, article):lang(zh) p, :where(.prose, article):lang(zh) li { line-height: var(--onsager-line-height-body-zh); overflow-wrap: anywhere; word-break: normal; }`. The `1.7` line-height is intended for 16 px body text, including 390 px phone layouts.

Use the [Shared UX Rules](../docs/ui-aesthetics-guidelines.md#shared-ux-rules) and the [interface parity rules](../docs/interface-parity.md) when applying these tokens in a product.

Use the system color preference by default. Set `data-theme="light"` or `data-theme="dark"` on `<html>` to override it. Remove the attribute to restore the system preference.

Copy `brand/tokens.css` into the consumer at the path shown and pin the copy to an Onsager commit.

| Stack | Import |
| --- | --- |
| Static HTML, with `brand/` next to the document | `<link rel="stylesheet" href="./brand/tokens.css">` |
| Vite/React, from `src/main.tsx` with `brand/` at the project root | `import '../brand/tokens.css';` |
| Rust and Axum, with `brand/` at the crate root and a page linking to `/brand/tokens.css` | `router.route("/brand/tokens.css", axum::routing::get(|| async { ([(axum::http::header::CONTENT_TYPE, "text/css; charset=utf-8")], include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/brand/tokens.css"))) }))` |

For example, set the page background to `var(--onsager-canvas)` and card backgrounds to `var(--onsager-surface)`. The stylesheet supplies values and the browser color scheme. Products apply the values to their own components.

## Apply by role

- **Links and focus.** Underline inline links. Use the focus color, width and offset with `:focus-visible` and keep the outline visible beyond the control.
- **Charts.** Use the chart series colors in order, plus distinct shapes, dashes or direct text labels. Check a minimum 3:1 contrast for meaningful marks against the actual plot surface after applying any opacity. Use a text alternative or readout for the data.
- **Status badges.** Show a visible label for every variant. Use good for a positive result, watch for something that needs attention, bad for a negative result, and not measured when evidence is absent. Use the corresponding ink and fill together. Keep unknown states distinct from zero and from failure.
- **Pills and filters.** Compact labels and interactive filters share pill geometry. Keep filter targets large enough for touch and expose selected state programmatically. Follow [UI-02 and UI-07](../docs/ui-aesthetics-guidelines.md#shared-ux-rules) for mobile control placement, persistence, and Reset behavior.
- **Summary drill-ins.** Follow [UI-08](../docs/ui-aesthetics-guidelines.md#shared-ux-rules) for URL targets, scrolling, temporary highlights, resolved items, and Back behavior.
- **Bottom tabs.** Use a compact bar with an icon and short visible label for each primary destination. Only an accessible More button that opens secondary destinations may be icon-only. Expose the current page, leave scrolling content above the bar, and apply the full bottom safe-area inset once as specified in [UI-12 and UI-26](../docs/ui-aesthetics-guidelines.md#shared-ux-rules).
- **Cards and empty states.** Start with a flat surface and a decorative hairline. Explain why a section is empty and provide a way forward when one exists.
- **Loading and progress.** Keep a visible status for the entire wait. Preserve the layout with a placeholder on first load or keep the last result visible during refresh. Label progress and show a count or percentage only when the total is known. Respect reduced-motion preferences.
- **Phone type.** Apply the body and control size roles when reviewing screens with a 14 px base. Keep labels legible and preserve the touch-target role when type wraps.

The [UI aesthetics guidelines](../docs/ui-aesthetics-guidelines.md) cover hierarchy, density and layout.

## Mobile patterns

These examples show how the [mobile comfort checks](../docs/ui-aesthetics-guidelines.md#34-mobile-comfort-checks) work in Ostrom. The images are sanitized 390 px light-theme fixture captures from [`onsager-ai/ostrom` `2ec29970`](https://github.com/onsager-ai/ostrom/tree/2ec29970) (CI run `47512939093`, artifact `15930232278`).

### Compact mobile header

At `≤ 720px`, keep the topbar to one row and place the title and frequent controls together. Let content begin immediately below it.

![Ostrom compact mobile header at 390 px](patterns/ostrom-compact-header-390.png)

### Folded filter sheet or panel

At `≤ 720px`, keep filters and secondary actions in the title/header row or fold them behind a filter chip, overflow menu, or sheet. A separate control bar takes space from the content.

![Ostrom folded filter control at 390 px](patterns/ostrom-folded-filter-390.png)

### Navigation: parent-back on phone, breadcrumbs on desktop

At `≤ 720px`, top-level roots have no back button. A drilled-down page shows a deterministic link to its parent, even when opened by URL. At `> 720px`, show clickable root-to-current breadcrumbs and no back buttons.

![Ostrom lane detail with parent-back navigation at 390 px](patterns/ostrom-navigation-rule-390.png)

## Preview and contrast

Open [the interactive token sheet](token-sheet.html) from a local checkout. See the rendered [390 px light](sheet-390-light.png), [390 px dark](sheet-390-dark.png), [728 px light](sheet-728-light.png), and [728 px dark](sheet-728-dark.png) views.

Across canvas, card, and raised surfaces, the four chart colors measure 5.26–7.93:1 in light mode and 6.75–12.18:1 in dark mode. Those ratios apply to opaque marks on the named backgrounds. Status label text over each tint composited on those same surfaces measures 4.72–6.02:1 in light mode and 4.82–8.24:1 in dark mode. Badge labels and chart labels carry the meaning in both themes.

## Earlier vendored tokens

These files supersede the earlier vendored token set as the shared reference for new adoption. They preserve the spacing scale, 44 px touch targets, and system preference with explicit light and dark overrides. They introduce a new property namespace and palette, and the CSS runs directly in the browser. Existing vendored consumers keep their pinned behavior and can migrate by mapping roles and checking their rendered surfaces. They may still rely on the earlier base styles, utilities, and workflow status roles.

## Duhem dashboard layouts

The [dashboard example](dashboard/index.html) shows Overview, Verifications,
run summaries, and check evidence using the shared tokens. It uses fictional
records. Browse the run list to open a passing, failed, or inconclusive run,
or select a verification to see its recent runs.

Serve the checkout with any static HTTP server to run the example. For
example, run `python3 -m http.server --bind 127.0.0.1 8000` from the checkout
and open `http://127.0.0.1:8000/brand/token-sheet.html`. The link carries the
token sheet's explicit theme selection to the dashboard.

To reuse the layouts, load `tokens.css` and `dashboard/layout.css`, import
`mountDashboard` from `dashboard/layout.js`, and call it with a root element
and a `{ verifications }` object. [The example data](dashboard/example.js)
shows the input shape. Supply the report's stored verdicts, UTC timestamps,
criteria, checks, and evidence. Verification and run IDs must be unique and
check IDs must be unique within each criterion. The returned cleanup function
removes the listeners for the mount. The reference app uses the page hash for
navigation and expects a host page that dedicates its hash to the dashboard.
