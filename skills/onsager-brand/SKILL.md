---
name: onsager-brand
description: Create and install distinct Onsager product and lane marks using the shared logo process.
---

# Onsager brand marks

Policy decision: Follow the owner's 2026-12-08 decision on the shared mark design, review, and installation process.

## Design rules

- Derive marks from the Onsager mark: monochrome square blocks on the 32×32 grid with the 10×10 core at `(11,11)`. Generate grid marks with `brand/logo-generator`.
- Never use generic icon sets. See [`brand/monochrome-marks.md`](../../brand/monochrome-marks.md) for the full geometry, grid, clearance, palette, and output specification.

## Prevent overlap

- Before generating candidates, inventory every mark currently in use: the Onsager mark, all product favicons, and all lane logos, including canonical 32×32 grid marks and existing bespoke (non-grid) marks. Include the full inventory in the existing-marks strip below the contact sheet for visual collision review. Keep `brand/logo-generator/reserved.json` complete for every canonical grid mark; its schema stores grid-mark geometries for automated generator collision checks. Check bespoke marks visually against the contact sheet strip.
- Check every candidate against every reserved and existing mark so its silhouette does not overlap an existing one. Use custom `--rects` for new candidates; do not reuse a named `--motif` already assigned to a mark.

## Review a contact sheet

- Make 3–4 distinct candidates for each requested name. Give each a concise, one-line rationale.
- Render candidates on a contact sheet, with a strip of all existing marks directly below them for side-by-side silhouette inspection. Export the sheet as a `.png` so it can be viewed inline.
- Get the owner's pick before committing the chosen mark, installing it, or setting it in T3.

## Install after the pick

- Commit the chosen SVG to the owning product or lane repository.
- Install it on the host at `~/.config/onsager/logos/<slug>.svg` and set that T3 project's `faviconPath` to the same path.
- Use one T3 project per lane so lanes that share a repository can still have distinct logos.

The shared generator and `reserved.json` were introduced by [PR #23](https://github.com/onsager-ai/onsager/pull/23), merged on 2026-12-08.
