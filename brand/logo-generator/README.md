# Deterministic Onsager logo generator

This zero-dependency Node ESM tool creates compact lane or product marks using Onsager's shared 32×32 frame and token palette. It makes no network requests. Generated SVGs are deterministic: the same name, role, glyph, and theme produce identical bytes. Every output is checked against the 1,024-byte UTF-8 limit before it is written.

## CLI

```sh
node brand/logo-generator/generate.mjs --name Atlas --role product --glyph rocket --theme auto --out ./atlas
node brand/logo-generator/generate.mjs --name Atlas --role product --glyph rocket --theme light --out ./atlas-static
node brand/logo-generator/generate.mjs --name Atlas --role product --glyph rocket --png --out ./atlas
```

`--theme auto` writes `logo.svg`, which follows the operating system color preference. `--theme light` or `--theme dark` writes static `logo-light.svg` and `logo-dark.svg`. `--png` additionally exports `favicon-{16,32,64}-{light,dark}.png` with Playwright Chromium. Set `PLAYWRIGHT_MODULE` to an installed Playwright module path when it is not resolvable by Node.

## Library

```js
import { generate, generateFiles } from './brand/logo-generator/generate.mjs';
const svg = generate({ name: 'Atlas', role: 'product', glyph: 'rocket', theme: 'auto' });
await generateFiles({ name: 'Atlas', role: 'product', glyph: 'rocket', out: './atlas' });
```

Glyph mode renders paths only. `--glyph monogram` uses a deterministic one- or two-letter name mark. Unknown role or glyph names also use the monogram, with a defined fallback role color. The monogram is the only mode that emits text.

## Role palette

| Role family | Token | Light | Dark | Default glyph |
| --- | --- | --- | --- | --- |
| coordination | chart-1 | `#174f9e` | `#87b6ff` | compass |
| architecture | chart-4 | `#773f94` | `#dcb6ff` | blocks |
| research | chart-2 | `#24663f` | `#80d3aa` | book-open |
| qa | status-watch | `#845012` | `#f3bd73` | shield-check |
| product | chart-3 | `#904a17` | `#f2b777` | trending-up |
| control-plane | chart-1 | `#174f9e` | `#87b6ff` | sliders-horizontal |
| telemetry | chart-4 | `#773f94` | `#dcb6ff` | activity |
| harness | chart-2 | `#24663f` | `#80d3aa` | wrench |
| code-maps | chart-3 | `#904a17` | `#f2b777` | git-branch |
| operations | muted | `#5a5a5f` | `#96969b` | server |
| commercial | status-good | `#24663f` | `#7cbe94` | briefcase |

The palette values are copied from `brand/tokens.json`; role families can share a token where the source palette has fewer pairs than families.

## Extend the data

Add a role in `roles.json` with `token`, exact `light` and `dark` hex values, and a default glyph already present in `glyphs.json`. Add glyph primitives to `glyphs.json` as compact SVG element strings in the 24×24 Lucide coordinate space. Keep them stroke-based and review their source icon before adding them. Run `node brand/logo-generator/test-generator.mjs` after changing either data file.

Lucide icons are ISC licensed. See [LICENSES/LUCIDE-MIT.txt](LICENSES/LUCIDE-MIT.txt) and https://lucide.dev.
