import { sunAltitude } from "../../shared/lib/sky-clock.js";

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

function ramp(stops, x) {
  if (x <= stops[0][0]) return stops[0].slice(1);
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i], t = (x - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, j) => Array.isArray(v) ? mix(v, b[j + 1], t) : lerp(v, b[j + 1], t));
    }
  }
  return stops[stops.length - 1].slice(1);
}

const SKY = [
  [-90, hex("#04060c"), hex("#0c1222")],
  [-18, hex("#060912"), hex("#121a2e")],
  [-10, hex("#0b1230"), hex("#2e2c4c")],
  [-4, hex("#1b2750"), hex("#9a6070")],
  [0, hex("#344d7e"), hex("#ec9466")],
  [6, hex("#6585b8"), hex("#f4bf8a")],
  [15, hex("#88a9d4"), hex("#f2dcbc")],
  [35, hex("#98bce2"), hex("#f2ede2")],
  [90, hex("#a3c5e8"), hex("#f5f2ea")],
];
const LIGHT = [
  [-90, hex("#7f96c4"), 0.22],
  [-8, hex("#9a8fb8"), 0.26],
  [-2, hex("#e58f62"), 0.45],
  [4, hex("#f7b77a"), 0.7],
  [14, hex("#ffe2b8"), 0.9],
  [35, hex("#fff4e2"), 1],
  [90, hex("#fff8ec"), 1],
];

export function skyState(y, m, d, minute) {
  const sunAlt = sunAltitude(y, m, d, minute);
  const [lightRgb, base] = ramp(LIGHT, sunAlt);
  return {
    sunAlt,
    day: sstep(-6, 6, sunAlt),
    sunVis: sstep(-8, 3, sunAlt),
    lightRgb,
    lightI: base * lerp(0.55, 1, sstep(-6, 3, sunAlt)),
  };
}

export function textShadow(state, L, lightText) {
  const k = 1.5 * state.lightI;
  return { tx: -L[0] * k, ty: -L[1] * k, blur: 5, color: `rgba(0,0,0,${((lightText ? 0.12 : 0.3) * state.day).toFixed(3)})` };
}

export function cardShadow(state, L) {
  const k = 3 * state.lightI;
  return { dx: -L[0] * k, dy: -L[1] * k + 2 };
}

export function waterSky(mode, sunAlt) {
  const alt = mode === "light" ? Math.max(sunAlt, 22) : mode === "dark" ? Math.min(sunAlt, -16) : sunAlt;
  const [zenRgb, horRgb] = ramp(SKY, alt);
  return { zenRgb, horRgb, night: mode === "light" ? 0 : mode === "dark" ? 1 : 1 - sstep(-14, -3, sunAlt) };
}
