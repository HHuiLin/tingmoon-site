export function sunDeclination(y, m, d) {
  const rad = Math.PI / 180;
  const n = Date.UTC(y, m - 1, d) / 86400000 + 2440587.5 - 2451545;
  const g = (357.528 + 0.9856003 * n) * rad;
  const lambda = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  return Math.asin(Math.sin(23.44 * rad) * Math.sin(lambda));
}

export function altitudeAt(declRad, hourDeg) {
  const rad = Math.PI / 180, lat = 34.5 * rad;
  const s = Math.sin(lat) * Math.sin(declRad) + Math.cos(lat) * Math.cos(declRad) * Math.cos(hourDeg * rad);
  return Math.asin(Math.max(-1, Math.min(1, s))) / rad;
}

export function sunTimes(y, m, d) {
  const c = -Math.tan((34.5 * Math.PI) / 180) * Math.tan(sunDeclination(y, m, d));
  const half = (Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI) * 720;
  return { rise: 720 - half, set: 720 + half };
}

export function sunAltitude(y, m, d, minute) {
  return altitudeAt(sunDeclination(y, m, d), (minute - 720) / 4);
}

export function isSkyDark(y, m, d, minute) {
  const t = sunTimes(y, m, d);
  return minute >= t.set + 20 || minute < t.rise - 20;
}

export function minutesToSkySwitch(y, m, d, minute) {
  const t = sunTimes(y, m, d);
  if (minute < t.rise - 20) return t.rise - 20 - minute;
  if (minute < t.set + 20) return t.set + 20 - minute;
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return 1440 - minute + sunTimes(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()).rise - 20;
}

export function waterDay(mode, y, m, d, minute) {
  if (mode === "light") return 1;
  if (mode === "dark") return 0;
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const t = sunTimes(y, m, d);
  return sstep(-20, 20, Math.min(minute - (t.rise - 20), t.set + 20 - minute));
}

export function stoneRgb(mode, dark, sunAlt, morning) {
  if (mode === "light") return [246, 244, 239];
  if (mode === "dark") return [15, 17, 20];
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (p, q, t) => p.map((v, i) => Math.round(v + (q[i] - v) * t));
  if (dark) return mix([22, 26, 33], [32, 38, 48], sstep(-18, -4, sunAlt));
  return mix(morning ? [200, 206, 204] : [212, 199, 186], [214, 210, 200], sstep(-4, 20, sunAlt));
}
