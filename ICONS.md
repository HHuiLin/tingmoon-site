# 安时 & 白话命书 · 图标规范（ICONS.md）

## Origin

Style: **玉玦拼块（Jelly Solid Duo）** — derived from `draw-icons` Jelly (Fill + Duo variant) and tailored to 安时's warm xuan-paper Light theme (`#F6F4EF` / `#181A1C`) and obsidian Dark theme (`#0F1114` / `#ECEAE4`). No strokes or outline forms are used anywhere in the set; every icon is composed from solid superellipse (`squircle`) and smooth organic shapes separated by uniform floating air gaps, matching the site's `12px` card radii, pill controls, and calm editorial rhythm.

## Rules

- **Canvas:** `viewBox="0 0 24 24"`, live area `20 × 20` (`x, y` in `2..22`), rounded to `0.01` units.
- **View:** Straight on, flat orthographic projection.
- **Construction:** Solid filled shapes only (`fill-rule="evenodd"`), zero strokes (`stroke="none"`). Container shapes use `figma-squircle` (`cornerSmoothing: 0.72`), never plain border-radius rectangles.
- **Weight & proportions:** Full-bodied solid silhouettes; optical circles span `r = 8.8..9.4`, square plates `18..19` wide, tall pillars/cards `18.5..19` high.
- **Ends and corners:** Smooth superellipse corners (`cornerSmoothing = 0.72`): `r = 2.6..2.8` on large bodies, `r = 1.4..2.0` on medium bars/tiles, `r = 1.15..1.35` on small pills and tabs.
- **Line quality:** Exact analytical geometry and Paper.js boolean operations; no wobble or hand-drawn jitter.
- **Tones and layers:** Two tones of `currentColor`:
  - Primary focal mass: `fill="currentColor"` (`opacity = 1`).
  - Secondary supporting mass: `fill="currentColor" fill-opacity="0.38"`.
  - Zero overlap between tones: whenever a primary piece sits inside or across a secondary piece, the expanded primary piece (`+gap`) is boolean-subtracted from the secondary piece.
- **Surface:** Plain flat fills; no grain, halftone, gradients, masks, or clipPaths.
- **Negative space:** Uniform `1.6` unit floating air gaps (`1.45..1.6` for tight inlaid tiles) separating every distinct piece; guaranteed `≥ 1.0` display pixel at `16px`.
- **Detail and proportion:** 2–5 distinct solid pieces per icon (exception: `pillars-grid` uses 4×2 stem-and-branch tiles and `theme-sun` uses 1 core + 8 pill rays).
- **Modifiers:** Inlaid or corner floating elements (`bookmark`, `sun-orb`, `today-tile`) clear a `1.45..1.6` unit gap out of the host shape via `PaperOffset.offset`.
- **Signature:** Floating superellipse solid blocks with `1.6` unit air channels and clean `100% / 38%` non-overlapping dual-tone contrast.

## Pipeline

Icons are generated in Node using `paper`, `paperjs-offset`, `figma-squircle`, and `svgpath`, then written as standalone SVGs in `web/shared/icons/*.svg` and compiled into `web/shared/ui/icons-data.js`.

```js
import paper from "paper";
import { PaperOffset } from "paperjs-offset";
import { getSvgPath } from "figma-squircle";
import svgpath from "svgpath";

export const GAP = 1.6;
export const SMOOTHING = 0.72;
export const SECONDARY_OPACITY = 0.38;

paper.setup(new paper.Size(24, 24));

export function squircle(x, y, width, height, cornerRadius) {
  const d = getSvgPath({
    width,
    height,
    cornerRadius: Math.min(cornerRadius, width / 2, height / 2),
    cornerSmoothing: SMOOTHING,
  });
  const item = new paper.Path(d);
  item.translate(new paper.Point(x, y));
  return item;
}

export function expand(item, delta = GAP) {
  return PaperOffset.offset(item, delta, { join: "round" });
}

export function cutLine(d, width = GAP) {
  return PaperOffset.offsetStroke(new paper.Path(d), width / 2, {
    cap: "round",
    join: "round",
  });
}

export function unite(items) {
  let acc = items[0].clone();
  for (let i = 1; i < items.length; i++) {
    const next = acc.unite(items[i]);
    acc.remove();
    acc = next;
  }
  return acc;
}

export function toDuoSvg(primary, secondary) {
  const dp = svgpath(primary.pathData).round(2).toString();
  const ds = secondary ? svgpath(secondary.pathData).round(2).toString() : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">`,
    ds ? `  <path fill="currentColor" fill-opacity="${SECONDARY_OPACITY}" fill-rule="evenodd" d="${ds}"/>` : "",
    `  <path fill="currentColor" fill-rule="evenodd" d="${dp}"/>`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join("\n") + "\n";
}
```

## Sizes

- **Primary canvas:** `24 × 24` for all UI icons (`16px`–`24px` display range; gaps verified at `16px` and `20px` via `sheet.mjs`).
- **Placement sizes:**
  - Header and footer brand mark: not an icon. It is the seal `seal.svg` made by `tools/make-seal.py`, shown with `web/shared/ui/BrandSeal.svelte` at `24px` (header) and `28px` (footer)
  - Hero portal rows (`pillars-grid`, `book-open`, `leaf-season`): `22px` (upgraded from `18px` to match the 1.2–1.4× ratio beside 18px Songti portal titles)
  - Mobile menu / Sheet close (`menu`, `close`): `20px` / `18px`
  - Pill buttons & Theme toggle (`calendar`, `theme-*`, `copy`, `check`, `download`, `compass`): `16px`–`18px`
  - Inline section badges & directional arrows (`arrow-*`, `chevron-*`, `play`, `pause`): `16px` (minimum `15px`; previously `14px` instances bumped to `15px–16px` so every `1.6` unit air gap stays ≥ 1 display pixel)

## Shared parts

- **Open folio pages (`book-open`):** Left leaf `M2.6 5.6 C2.6 4.4 3.6 3.5 4.8 3.7 L9.8 4.6 C10.6 4.8 11.1 5.5 11.1 6.3 L11.1 18.6 C11.1 19.6 10.2 20.3 9.2 20.1 L4.3 19.2 C3.3 19.0 2.6 18.1 2.6 17.1 Z`; right leaf mirrored across `x = 12` (leaving `1.8` unit center spine channel).
- **Circular dial base (`theme-night`, `compass`, `check`):** Circle `r = 8.8..9.2`.
- **Pill shaft (`arrow-right`, `arrow-up-right`, `download`, `menu`):** `squircle` thickness `3.4..3.8` units (`r = 1.7..1.9`).
- **Top ring tabs (`calendar`):** `squircle(6.8, 2.0, 2.6, 2.6, 1.15)` and `squircle(14.6, 2.0, 2.6, 2.6, 1.15)`.

## Decisions

- **No linear / outline icons:** Rejected all outline, keyline, Thumbprint, and Vellum drafts per user direction; every icon is strictly pure filled solid geometry.
- **Sky theme (`theme-sky`):** Primary half sun on the horizon (circle `r = 6.4` at `(12, 13.6)`, cut below `y = 13.6`); secondary horizon pill (`18 × 2.4`) and a shorter reflection pill (`11 × 2.0`) below it, each `1.6` apart. Replaces `theme-system`, which was removed with the follow-system option.
- **No moon phase in `theme-night`:** Respects the project design red line banning moon phases; Dark mode uses a nocturnal sky disc with a four-point North Star (`墨玉观星`) instead of a crescent moon.
- **No Figma pipeline:** Icons are authored directly as standalone SVGs in `web/shared/icons/*.svg` via the Paper.js pipeline above, synced into `web/shared/ui/icons-data.js` with `node tools/sync-icons.mjs`, and inspected locally with `sheet.mjs`.
- **Single fixed secondary opacity (`0.38`):** Avoids CSS variable dependencies inside raw `.svg` files while maintaining crisp two-tone separation on both `#F6F4EF` (Light) and `#0F1114` (Dark) backgrounds.

## Neighbors

Render every new icon beside `compass.svg`, `pillars-grid.svg`, and `book-open.svg` in `sheet.mjs` at `16px` and `20px` (both Light and `--dark`) to check optical mass, gap openness, and two-tone balance.
