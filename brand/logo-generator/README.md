# Onsager monochrome mark generator

This dependency-free Node ESM generator creates monochrome `32×32` SVG marks. Every mark has the mandatory `10×10` core at `(11,11)` and a 4–8 rectangle perimeter arrangement using sharp 4 px bars or nodes within `2..30`. Perimeter elements keep at least 5 px clearance from the core, except radial spoke bars sized `4×7` or `7×4`, which keep at least 2 px clearance. SVG output has no text elements and stays within 550 B.

## Generate a mark

```sh
node brand/logo-generator/generate.mjs --name Atlas
node brand/logo-generator/generate.mjs --name Atlas --role product --motif relay-bus --theme dark --out ./atlas
node brand/logo-generator/generate.mjs --name Atlas --rects '[[14,2,4,4],[26,14,4,4],[14,26,4,4],[2,14,4,4]]' --theme currentColor --out ./atlas
node brand/logo-generator/generate.mjs --manifest ./marks.jsonl --out ./marks
node brand/logo-generator/generate.mjs --name Atlas --png --out ./atlas
```

`--role` is an optional SHA-256 salt. The normalized name (Unicode NFKC, trimmed, whitespace-collapsed, and lowercased) plus that optional salt selects one of 32 fixed, balanced fallback arrangements. Repeated input produces the same geometry. `--motif` selects a named arrangement in `motifs.json`; `--rects` accepts a JSON array of `[x,y,width,height]` perimeter tuples. The mandatory core may be included in custom tuples. Every `--motif` and `--rects` invocation checks `reserved.json` for collisions with other products and lanes, whether or not custom tuples include the core. A reserved geometry is allowed only when `--name` matches that entry's name, case-insensitively after normalization.

`reserved.json` contains 13 grid marks: Onsager AI, Ostrom, Duhem, Semon, Tolmap, Kirzner, Agent Workbench, Follett, Brooks, Peirce, Gutenberg, Barnard, and Bush. Bespoke non-grid custom marks follow the exceptions in [`../monochrome-marks.md`](../monochrome-marks.md) and are not counted among these generator-reserved grid marks.

A manifest is UTF-8 JSON Lines: one object per line, with `name` and optional `role`, `motif`, or `rects`. Each mark is written to a name-based subdirectory. `--theme auto` writes `logo.svg` using the light/dark system preference. `--theme light` and `--theme dark` write static `logo-light.svg` or `logo-dark.svg`. `--theme currentColor` writes a symbol-only `logo.svg`. The `--png` option exports 16, 32, and 64 px light and dark PNGs through an already-installed Playwright Chromium; it does not download dependencies.

## Monochrome themes

| Theme | SVG fill | Use |
| --- | --- | --- |
| `auto` | `currentColor` | Adapts to light and dark system appearance |
| `light` | `#111111` | Static light mark |
| `dark` | `#f2f2f2` | Static dark mark |
| `currentColor` | `currentColor` | Clean symbol-only mark |

The generator deliberately has no role palette or color-token mapping. See [`../monochrome-marks.md`](../monochrome-marks.md) for the canonical mark rules and reserved marks.
