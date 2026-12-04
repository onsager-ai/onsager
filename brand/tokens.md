# Brand tokens

The mark uses a monochrome palette: `#111111` in light mode and `#f2f2f2` in dark mode. Its coordinate system is an integer `0 0 32 32` grid, with a 10×10 central square motif. Use `currentColor` for the mark fill so it follows the surrounding text color.

## Product UI tokens

The Ostrom PWA, Hayek portal, and Kirzner app share a light gray canvas, white cards, and black-and-charcoal dark surfaces. Use the system palette for chrome and place the product’s own mark in the top bar. The [UI aesthetics guidelines](../docs/ui-aesthetics-guidelines.md#32-concrete-rules-quick-reference-tokens) define the geometry and type defaults for new work.

![Light and dark token sheet with swatches for system backgrounds, text and status, plus type and geometry defaults](token-sheet.svg)

### Shipped color values

Pairs read **light / dark**. Alpha is expressed as a percentage of the named color.

| Role | Ostrom PWA | Hayek portal | Kirzner app |
| --- | --- | --- | --- |
| Canvas | `#F2F2F7 / #000000` | Same | Same |
| Card surface | `#FFFFFF / #1C1C1E` | Same | Same |
| Raised surface | `#E5E5EA / #202022` | `#E5E5EA / #2C2C2E` | Same as Hayek |
| Primary text | `#1C1C1E / #F2F2F7` | `#000000 / #F2F2F7` | Same as Hayek |
| Secondary text | `#5A5A5F / #8E8E93` | `#6C6C70 / #8E8E93` | Same as Ostrom |
| Border | `#D1D1D6 / #38383A` | `#C6C6C8 / #38383A` | Same as Hayek |
| Decorative divider | Black 8% / white 7% | Black 8% / white 10% | Same as Hayek |
| Card border | Black 8% / transparent | Black 6% / white 6% | Same as Hayek |
| Good text | `#15682D / #34C759` | `#24663F / #72B38A` | Same as Hayek |
| Watch text | `#845012 / #F3BD73` | Same | Same |
| Bad text | `#A02D2C / #FFAAA2` | No dedicated bad token | `#B72424 / #F87171` |
| Good tint | Good text at 8% in both themes | Good text at 11% / 14% | Same as Hayek |
| Watch tint | `#E5A03C` at 14% in both themes | `#E5A03C` at 14% / 15% | Same as Hayek |
| Bad tint | `#E5484D` at 14% in both themes | No dedicated bad token | Bad text at 11% / 14% |

### Shipped type, geometry, and chrome

All three use the system sans stack with tabular figures. Cards use the surface color and a thin border, with no outer shadow.

| | Ostrom PWA | Hayek portal | Kirzner app |
| --- | --- | --- | --- |
| Type | 14 px base at 1.4. Phone title 18 px, decision actions 15 px, inputs 16 px. | 14 px base at 1.5. Listing title 18 px, card title 16 px, report title 25–32 px. | 14 px base at 1.5. Campaign overview body 15 px, card headings 16–18 px, page title 25–32 px. |
| Spacing | 14 px phone content gutter, 12 × 14 px band padding, 8 px grouped gap. | 16 px gutter, 14 × 16 px card padding, 8 px listing gap, 24 px month gap. | 14–42 px fluid gutter, 16–20 px card padding, 12 px page gap. |
| Radius | 14 px card, 10 px row, 20 px dialog. | 14 px card, 10 px report inset, 8 px figure. | 14 px panel, 10 px input and drawer. |
| Controls | 44 px for header controls. Uses pill corners and circular icon buttons. | 44 px for filters and back. Uses pill corners and a circular back button. | 44 px for touch buttons, 48 px for mobile nav. Uses pill corners for navigation and buttons. |
| Elevation | Floating menu `0 8px 24px`, dialog `0 20px 48px`, bottom nav `0 10px 30px`. Black shadow at 14% / 45%. | Opaque listing header and blurred report bar. Inset rule for neutral report elements, with flat listing cards. | Chart tooltip `0 4px 14px`, bottom nav `0 10px 30px`. Black shadow at 14% / 45%. |
| Top bar and mark | Canvas at 82% / 78%. The 22 px Ostrom mark is in the phone bar and desktop side rail. | Solid canvas and a 24 px Hayek mark in the listing. The report bar uses canvas at 74% / 72% with a back button. | Canvas at 74% / 72%. A 30 px tile uses the inverse system fill and a “K” glyph. |

Translucent bars in these surfaces use `blur(20px) saturate(180%)`. The system theme drives the Hayek portal. Ostrom and Kirzner also offer explicit theme choices.

### Suggested mapping for new screens

- **Color.** Take the shared canvas and card colors. Use Kirzner’s raised, text and status values for a complete starting palette. Match the product’s existing semantic colors when working on an existing screen. Pair each colored status with its text label. Keep dividers decorative, and use a higher-contrast outline where a control depends on its border to be identifiable.
- **Top bar.** Use solid canvas by default. Where content scrolls behind translucent chrome, try the shipped 74% / 72% treatment and check text contrast over the content. Put the actual product mark in the bar with its monochrome treatment.
- **Type.** Use 15–16 px for body and controls, with 400 weight for body, 500 for controls, and 1.45–1.55 line height for prose. Use 17–18 px card titles, 20–22 px section headings, and 24–28 px page titles, with 600 weight and 1.2–1.3 line height.
- **Spacing and radius.** Use 4, 8, 12, 16, 20, 24, and 32 px layout steps. Set card padding at 16–20 px and section gaps at 24–32 px. Use 4–6 px badge, 6–8 px control, 10–12 px card, and 12–16 px dialog or sheet radii. Keep compact pills at or below 28 px tall and preserve a 44 px touch target where needed.
- **Elevation.** Start with flat cards. Reserve shadows for floating surfaces, such as Ostrom’s menu shadow, and use surface color and a hairline for everyday separation.

The proposed palette choices are for new work. The geometry and type ranges above come from the published guidelines. The shipped values explain existing differences, including the 14 px bases and 14 px cards.

### Source snapshots

- **Ostrom PWA.** [Dashboard HTML and inline CSS at `1f23548`](https://github.com/onsager-ai/ostrom/blob/1f23548b87b7a3500491fca37c0ab3c48b48153a/src/platform/dashboard-v2.html#L18-L67).
- **Hayek portal.** Styles verified against the published listing’s embedded CSS. The [public guidelines snapshot](https://github.com/onsager-ai/onsager/blob/378ed8b912c83d5a84b0e14e4732ae3e55199197/docs/ui-aesthetics-guidelines.md) captures the shared guidance. The portal’s pinned deployment provenance is available in the internal handoff.
- **Kirzner app.** [Theme and component CSS at `1ccaaca`](https://github.com/onsager-ai/kirzner/blob/1ccaacae2fc200ce02e55ee679fd503ab332d6af/frontend/src/styles.css) and [product shell at the same revision](https://github.com/onsager-ai/kirzner/blob/1ccaacae2fc200ce02e55ee679fd503ab332d6af/frontend/src/components/shell.tsx#L70-L84).
