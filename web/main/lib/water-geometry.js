export const WATER_NARROW_MAX = 960;
export const INK_MIN_SIZE = 48;
export const TIME_BACK_ROOM = 42;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mod = (a, n) => ((a % n) + n) % n;

export function waterLayout(W, H, rowBottom = 0) {
  const narrow = W <= WATER_NARROW_MAX;
  const shore = H * (narrow ? 0.66 : 0.93);
  const base = H * (narrow ? 0.56 : 0.82);
  const arcTop = Math.max(narrow ? 70 : 90, H * 0.1);
  const cx = narrow ? 0.5 * W : 0.7 * W;
  const top = rowBottom + TIME_BACK_ROOM + 16;
  const bottom = shore - 16;
  const cy = narrow ? (top + bottom) / 2 : 0.48 * H;
  let size = narrow ? Math.min(0.27 * H, 0.6 * W, bottom - top) : Math.min(0.36 * H, 0.26 * W);
  if (size < INK_MIN_SIZE) size = 0;
  return { W, H, narrow, shore, base, arcTop, glyph: { x: cx - size / 2, y: cy - size / 2, size } };
}

export function glintPoint(layout, minute, sunAlt) {
  const { W, base, arcTop } = layout;
  return {
    x: (W * mod(minute + 60, 1440)) / 1440,
    y: Math.max(arcTop * 0.6, base - (clamp(sunAlt, -20, 90) / 90) * 1.3 * (base - arcTop)),
  };
}

export function lightVec(layout, glint) {
  const dx = glint.x - layout.W / 2, dy = glint.y - layout.H / 2;
  const len = Math.max(Math.hypot(dx, dy), 0.25 * Math.min(layout.W, layout.H));
  return [dx / len, dy / len];
}

export const dragMinutes = (dx, W) => (dx / W) * 1440;

export const inkProgress = (minute) => mod(minute + 60, 120) / 120;

export function inkLook(p, waterDay) {
  const t = sstep(0.35, 0.65, waterDay);
  return {
    rgb: [236, 234, 228].map((c, i) => Math.round(lerp(c, [24, 26, 28][i], t))),
    opacity: lerp(0.5, 0.88, waterDay) * (1 - 0.8 * sstep(0.1, 1, p)),
    blur: 0.06 * p,
  };
}

export function classifyMove(dx, dy, slopPx = 5) {
  if (Math.hypot(dx, dy) < slopPx) return "pending";
  return Math.abs(dy) > Math.abs(dx) ? "scroll" : "drag";
}
