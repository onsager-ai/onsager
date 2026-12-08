# Onsager monochrome marks

## Geometry and output

Marks use a `32×32` viewBox with active geometry inside the `2..30` area and a 2 px outer margin. Use sharp rectangles (`rx="0"`), no text, and keep SVG files at or below 550 B. The standard core-and-perimeter grammar uses the exact `10×10` core rectangle at `(11,11)`. Perimeter bars and nodes are 4 px thick and keep 5 px clearance from the core. Radial spoke bars may be `4×7` or `7×4` with at least 2 px clearance from the core. Check that the silhouette remains legible at 16 px.

Use only `#111111` for light marks, `#f2f2f2` for dark marks, and `currentColor` for adaptable or symbol-only marks. Adaptive favicons set `:root { color: #111111; }` and use `@media (prefers-color-scheme: dark)` to set `:root { color: #f2f2f2; }`.

## Valid mark families

1. **Core-and-perimeter marks (standard and generator target).** The mandatory `(11,11,10,10)` core is paired with 4–8 perimeter bars or nodes. Onsager AI, Agent Workbench, Ostrom, Duhem, Semon, Tolmap, Kirzner, Follett, Brooks, Peirce, Gutenberg, Barnard, and Bush use this family.
2. **Bespoke monochrome marks (exception path).** A custom `32×32` geometric silhouette may replace the standard core-and-perimeter arrangement when the design requires it. It still follows the monochrome palette, `2..30` active area, 16 px legibility, and 550 B SVG limit.

## Reserved core-and-perimeter marks

The logo generator owns the canonical rectangle tuples for 13 reserved grid marks in `brand/logo-generator/reserved.json`. Every `--motif` and `--rects` invocation checks that file for collisions with other products or lanes, including perimeter-only custom tuples; a matching reserved geometry is allowed only when the normalized `--name` matches its owner. Deterministic fallback marks are also checked. Bespoke non-grid monochrome marks use the exception path above and are outside the 13 grid marks. `motifs.json` holds named arrangements and the 32-entry fallback bank. SHA-256 of the normalized name and optional role salt chooses fallback geometry deterministically. Batch manifests use UTF-8 JSON Lines with one configuration object per entry.

| Mark | Canonical rectangles `[x,y,width,height]` |
| --- | --- |
| Onsager AI | `[2,2,7,7] [23,2,7,7] [2,23,7,7] [23,23,7,7] [11,11,10,10]` |
| Agent Workbench | `[2,26,4,4] [14,26,4,4] [26,26,4,4] [11,11,10,10]` |
| Ostrom | `[11,2,10,4] [26,11,4,10] [11,26,10,4] [2,11,4,10] [11,11,10,10]` |
| Duhem | `[2,2,28,4] [2,26,28,4] [2,6,4,20] [26,6,4,20] [11,11,10,10]` |
| Semon | `[2,2,14,4] [2,6,4,12] [26,14,4,12] [16,26,14,4] [11,11,10,10]` |
| Tolmap | `[2,2,19,4] [26,2,4,19] [11,26,19,4] [2,11,4,19] [11,11,10,10]` |
| Kirzner | `[2,2,19,4] [2,6,4,20] [2,26,24,4] [26,11,4,19] [26,2,4,4] [11,11,10,10]` |
| Follett | `[14,2,4,7] [14,23,4,7] [2,14,7,4] [23,14,7,4] [11,11,10,10]` |
| Brooks | `[2,2,28,4] [2,11,4,19] [26,11,4,19] [11,26,10,4] [11,11,10,10]` |
| Peirce | `[2,14,4,4] [21,2,9,4] [26,6,4,5] [21,26,9,4] [26,21,4,5] [11,11,10,10]` |
| Gutenberg | `[11,11,10,10]` `[2,2,12,4]` `[18,2,12,4]` `[2,26,8,4]` `[22,26,8,4]` |
| Barnard | `[11,11,10,10]` `[2,2,4,16]` `[14,2,4,7]` `[26,2,4,24]` `[20,26,10,4]` |
| Bush | `[11,11,10,10]` `[16,2,14,4]` `[26,6,4,6]` `[23,12,7,4]` `[2,20,7,4]` `[2,24,4,6]` `[6,26,12,4]` |
