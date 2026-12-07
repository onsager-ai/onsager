# Onsager grid mark generator

This dependency-free Node ESM generator makes compact marks from the shared Onsager grid. It uses no network access or timestamps. The SVG viewBox is `0 0 32 32`; its three columns and rows have 2 px outer margins, widths and heights `7, 10, 7`, and 2 px gutters. Each mark is a set of sharp solid squares with no frame, rounded corners, or text. The reference arrangement `101/010/101` is reserved for Onsager AI.

## Add a mark

Add one object per line to a JSON manifest:

```json
[
  { "name": "Atlas", "role": "product", "pattern": "growth" },
  { "name": "Sample", "role": "research" }
]
```

The pattern may be a name from `patterns.json` or a literal grid such as `111/010/010`. When omitted, SHA-256 of the name followed by the role selects a grid from the fixed balanced fallback bank. The same input always selects the same output.

```sh
node brand/logo-generator/generate.mjs --name Atlas --role product --pattern growth --theme auto --out ./atlas
node brand/logo-generator/generate.mjs --name Atlas --role product --theme light --out ./atlas
node brand/logo-generator/generate.mjs --manifest ./marks.json --out ./marks
node brand/logo-generator/generate.mjs --manifest ./marks.json --out ./marks --png
```

`--theme auto` writes `logo.svg` with light and dark system color preferences. `--theme light` or `--theme dark` writes its corresponding static `logo-light.svg` or `logo-dark.svg`. `--png` exports 16, 32, and 64 px light and dark PNGs using an already-installed Playwright Chromium. Set `PLAYWRIGHT_MODULE` to an installed Playwright module when it is not at the default local path.

## Role colors

Colors are copied from the role tokens in `brand/tokens.json`.

| Role family | Token | Light | Dark |
| --- | --- | --- | --- |
| coordination | mark | `#111111` | `#f2f2f2` |
| architecture | chart-1 | `#174f9e` | `#87b6ff` |
| control-plane | chart-1 | `#174f9e` | `#87b6ff` |
| research | chart-4 | `#773f94` | `#dcb6ff` |
| code-maps | chart-4 | `#773f94` | `#dcb6ff` |
| qa | chart-2 | `#24663f` | `#80d3aa` |
| telemetry | chart-2 | `#24663f` | `#80d3aa` |
| product | chart-3 | `#904a17` | `#f2b777` |
| commercial | chart-3 | `#904a17` | `#f2b777` |
| operations | muted | `#5a5a5f` | `#aaaab1` |
| harness | status-watch | `#845012` | `#f3bd73` |

## Extend patterns and roles

Add named 3×3 arrangements to `patterns.json`. A pattern must contain nine binary cells and must not equal the reserved Onsager AI arrangement. The 24-entry fallback bank contains balanced 4–6 square arrangements with occupied top and bottom rows and left and right columns. Add role families to `roles.json` with the exact token name and light/dark values from `brand/tokens.json`. Run `node brand/logo-generator/test-generator.mjs` after changing either file.
