const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

const KE_LABELS = [
  "初一刻",
  "初二刻",
  "初三刻",
  "初四刻",
  "正一刻",
  "正二刻",
  "正三刻",
  "正四刻",
];

const REFERENCE_LAT_RAD = (34.5 * Math.PI) / 180;
const OBLIQUITY_SIN = Math.sin((23.44 * Math.PI) / 180);

export const SSR_DEFAULT_MINUTE = 720;

export const SHICHEN_LIST = [
  {
    index: 0,
    zhi: "子",
    label: "子时",
    ancient: "夜半",
    rangeText: "23:00–01:00",
    centerMinute: 0,
    wxCls: "wx-shui",
    light: { a: [0.22, 0.34, 0.5], b: [0.38, 0.45, 0.58], c: [0.56, 0.62, 0.72] },
    dark: { a: [0.15, 0.28, 0.48], b: [0.23, 0.31, 0.46], c: [0.54, 0.66, 0.84] },
  },
  {
    index: 1,
    zhi: "丑",
    label: "丑时",
    ancient: "鸡鸣",
    rangeText: "01:00–03:00",
    centerMinute: 120,
    wxCls: "wx-tu",
    light: { a: [0.26, 0.39, 0.5], b: [0.46, 0.5, 0.57], c: [0.62, 0.56, 0.48] },
    dark: { a: [0.17, 0.31, 0.44], b: [0.27, 0.33, 0.42], c: [0.58, 0.56, 0.52] },
  },
  {
    index: 2,
    zhi: "寅",
    label: "寅时",
    ancient: "平旦",
    rangeText: "03:00–05:00",
    centerMinute: 240,
    wxCls: "wx-mu",
    light: { a: [0.33, 0.48, 0.54], b: [0.62, 0.56, 0.52], c: [0.74, 0.44, 0.38] },
    dark: { a: [0.21, 0.38, 0.45], b: [0.42, 0.36, 0.38], c: [0.78, 0.47, 0.41] },
  },
  {
    index: 3,
    zhi: "卯",
    label: "卯时",
    ancient: "日出",
    rangeText: "05:00–07:00",
    centerMinute: 360,
    wxCls: "wx-mu",
    light: { a: [0.78, 0.54, 0.38], b: [0.52, 0.63, 0.6], c: [0.76, 0.36, 0.28] },
    dark: { a: [0.56, 0.36, 0.24], b: [0.28, 0.42, 0.44], c: [0.84, 0.45, 0.35] },
  },
  {
    index: 4,
    zhi: "辰",
    label: "辰时",
    ancient: "食时",
    rangeText: "07:00–09:00",
    centerMinute: 480,
    wxCls: "wx-tu",
    light: { a: [0.68, 0.62, 0.42], b: [0.42, 0.58, 0.54], c: [0.74, 0.42, 0.29] },
    dark: { a: [0.46, 0.41, 0.26], b: [0.24, 0.4, 0.39], c: [0.8, 0.49, 0.34] },
  },
  {
    index: 5,
    zhi: "巳",
    label: "巳时",
    ancient: "隅中",
    rangeText: "09:00–11:00",
    centerMinute: 600,
    wxCls: "wx-huo",
    light: { a: [0.74, 0.64, 0.4], b: [0.46, 0.6, 0.52], c: [0.76, 0.39, 0.26] },
    dark: { a: [0.5, 0.43, 0.25], b: [0.26, 0.41, 0.36], c: [0.82, 0.46, 0.32] },
  },
  {
    index: 6,
    zhi: "午",
    label: "午时",
    ancient: "日中",
    rangeText: "11:00–13:00",
    centerMinute: 720,
    wxCls: "wx-huo",
    light: { a: [0.76, 0.61, 0.36], b: [0.6, 0.64, 0.5], c: [0.76, 0.33, 0.24] },
    dark: { a: [0.54, 0.42, 0.23], b: [0.36, 0.42, 0.32], c: [0.84, 0.41, 0.3] },
  },
  {
    index: 7,
    zhi: "未",
    label: "未时",
    ancient: "日昳",
    rangeText: "13:00–15:00",
    centerMinute: 840,
    wxCls: "wx-tu",
    light: { a: [0.75, 0.57, 0.36], b: [0.56, 0.59, 0.49], c: [0.74, 0.36, 0.26] },
    dark: { a: [0.52, 0.38, 0.23], b: [0.34, 0.38, 0.31], c: [0.82, 0.43, 0.31] },
  },
  {
    index: 8,
    zhi: "申",
    label: "申时",
    ancient: "哺时",
    rangeText: "15:00–17:00",
    centerMinute: 960,
    wxCls: "wx-jin",
    light: { a: [0.74, 0.52, 0.34], b: [0.47, 0.52, 0.56], c: [0.74, 0.34, 0.25] },
    dark: { a: [0.52, 0.35, 0.22], b: [0.28, 0.35, 0.42], c: [0.83, 0.42, 0.31] },
  },
  {
    index: 9,
    zhi: "酉",
    label: "酉时",
    ancient: "日入",
    rangeText: "17:00–19:00",
    centerMinute: 1080,
    wxCls: "wx-jin",
    light: { a: [0.74, 0.41, 0.32], b: [0.44, 0.45, 0.56], c: [0.78, 0.36, 0.26] },
    dark: { a: [0.54, 0.28, 0.23], b: [0.27, 0.3, 0.44], c: [0.86, 0.44, 0.32] },
  },
  {
    index: 10,
    zhi: "戌",
    label: "戌时",
    ancient: "黄昏",
    rangeText: "19:00–21:00",
    centerMinute: 1200,
    wxCls: "wx-tu",
    light: { a: [0.46, 0.38, 0.52], b: [0.64, 0.44, 0.42], c: [0.7, 0.34, 0.31] },
    dark: { a: [0.32, 0.26, 0.44], b: [0.45, 0.29, 0.3], c: [0.78, 0.4, 0.35] },
  },
  {
    index: 11,
    zhi: "亥",
    label: "亥时",
    ancient: "人定",
    rangeText: "21:00–23:00",
    centerMinute: 1320,
    wxCls: "wx-shui",
    light: { a: [0.26, 0.37, 0.51], b: [0.4, 0.46, 0.56], c: [0.6, 0.52, 0.54] },
    dark: { a: [0.18, 0.29, 0.46], b: [0.26, 0.33, 0.44], c: [0.58, 0.56, 0.72] },
  },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpRgb(c1, c2, t) {
  return [
    c1[0] + (c2[0] - c1[0]) * t,
    c1[1] + (c2[1] - c1[1]) * t,
    c1[2] + (c2[2] - c1[2]) * t,
  ];
}

export function normalizeMinute(minute) {
  return ((minute % 1440) + 1440) % 1440;
}

export function shortestMinuteDelta(fromMin, toMin) {
  let diff = normalizeMinute(toMin) - normalizeMinute(fromMin);
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  return diff;
}

export function minuteToSvgDeg(minute) {
  return ((normalizeMinute(minute) / 1440) * 360 + 90) % 360;
}

export function svgDegToMinute(deg) {
  const norm = (((deg - 90) % 360) + 360) % 360;
  return (norm / 360) * 1440;
}

export function getShichenIndex(minute) {
  const shifted = normalizeMinute(minute + 60);
  return Math.floor(shifted / 120) % 12;
}

export function formatClockText(minute) {
  const whole = Math.floor(normalizeMinute(minute) + 1e-6) % 1440;
  const h = Math.floor(whole / 60);
  const m = whole % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function getHourGanzhi(ganzhiDay, minute) {
  const norm = normalizeMinute(minute);
  const idx = getShichenIndex(norm);
  const dayStem = typeof ganzhiDay === "string" ? ganzhiDay.charAt(0) : "";
  const rawDayIdx = STEMS.indexOf(dayStem);
  if (rawDayIdx < 0) return `${SHICHEN_LIST[idx].zhi}时`;
  const effectiveDayIdx = norm >= 23 * 60 ? (rawDayIdx + 1) % 10 : rawDayIdx;
  const ziStemIdx = (effectiveDayIdx % 5) * 2;
  const hourStem = STEMS[(ziStemIdx + idx) % 10];
  return `${hourStem}${SHICHEN_LIST[idx].zhi}`;
}

export function getSolarKinematics(exactLongitude, minute) {
  const norm = normalizeMinute(minute);
  const lonRad = ((exactLongitude || 0) * Math.PI) / 180;
  const decRad = Math.asin(clamp(OBLIQUITY_SIN * Math.sin(lonRad), -1, 1));
  const cosH0 = clamp(-Math.tan(REFERENCE_LAT_RAD) * Math.tan(decRad), -1, 1);
  const halfDayMin = (Math.acos(cosH0) / Math.PI) * 720;
  const sunriseMin = 720 - halfDayMin;
  const sunsetMin = 720 + halfDayMin;

  const hourAngle = ((norm - 720) / 720) * Math.PI;
  const sinAlt =
    Math.sin(REFERENCE_LAT_RAD) * Math.sin(decRad) +
    Math.cos(REFERENCE_LAT_RAD) * Math.cos(decRad) * Math.cos(hourAngle);
  const altitudeDeg = (Math.asin(clamp(sinAlt, -1, 1)) * 180) / Math.PI;
  const daylight = smoothstep(-8, 22, altitudeDeg);
  const isDaytime = altitudeDeg >= -0.8;

  const sunAngleDeg = minuteToSvgDeg(norm);
  const sunRad = (sunAngleDeg * Math.PI) / 180;
  const sunVec = [Math.cos(sunRad), -Math.sin(sunRad)];

  const altNorm = clamp(altitudeDeg / 78, 0, 1);
  const shadowScale = isDaytime ? clamp(1 - altNorm * 0.56, 0.42, 1) : 0.72;

  return {
    sunriseMin,
    sunsetMin,
    sunriseDeg: minuteToSvgDeg(sunriseMin),
    sunsetDeg: minuteToSvgDeg(sunsetMin),
    altitudeDeg: Number(altitudeDeg.toFixed(1)),
    daylight,
    isDaytime,
    sunAngleDeg,
    sunVec,
    shadowScale,
  };
}

function blendTonePair(t1, t2, weight, seasonTone) {
  const a = lerpRgb(t1.a, t2.a, weight);
  const b = lerpRgb(t1.b, t2.b, weight);
  const c = lerpRgb(t1.c, t2.c, weight);
  if (!seasonTone) return { a, b, c };
  return {
    a: lerpRgb(a, seasonTone.a, 0.2),
    b: lerpRgb(b, seasonTone.b, 0.2),
    c: lerpRgb(c, seasonTone.c, 0.16),
  };
}

export function blendShichenPalette(minute, seasonPalette) {
  const norm = normalizeMinute(minute);
  const pos = norm / 120;
  const i0 = Math.floor(pos) % 12;
  const i1 = (i0 + 1) % 12;
  const frac = pos - Math.floor(pos);
  const eased = frac * frac * (3 - 2 * frac);
  const p0 = SHICHEN_LIST[i0];
  const p1 = SHICHEN_LIST[i1];

  return {
    light: blendTonePair(p0.light, p1.light, eased, seasonPalette?.light),
    dark: blendTonePair(p0.dark, p1.dark, eased, seasonPalette?.dark),
  };
}

function toHexByte(v) {
  return clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, "0");
}

export function deriveThemeColorHex(minute, seasonPalette, isDark) {
  const pal = blendShichenPalette(minute, seasonPalette);
  const base = isDark ? [15 / 255, 17 / 255, 20 / 255] : [246 / 255, 244 / 255, 239 / 255];
  const accent = isDark ? pal.dark.a : pal.light.a;
  const mixAmount = isDark ? 0.14 : 0.085;
  const mixed = lerpRgb(base, accent, mixAmount);
  return `#${toHexByte(mixed[0])}${toHexByte(mixed[1])}${toHexByte(mixed[2])}`;
}

export function getShichenSnapshot(minute, solar) {
  const norm = normalizeMinute(minute);
  const shifted = normalizeMinute(norm + 60);
  const index = Math.floor(shifted / 120) % 12;
  const minuteInShichen = shifted - index * 120;
  const keIndex = clamp(Math.floor(minuteInShichen / 15), 0, 7);
  const meta = SHICHEN_LIST[index];
  const kinematics = getSolarKinematics(solar?.exactLongitude ?? 0, norm);
  const palette = blendShichenPalette(norm, solar?.palette);

  return {
    minute: norm,
    clockText: formatClockText(norm),
    index,
    zhi: meta.zhi,
    label: meta.label,
    ancient: meta.ancient,
    rangeText: meta.rangeText,
    keIndex,
    keLabel: KE_LABELS[keIndex],
    hourGanzhi: getHourGanzhi(solar?.ganzhiDay, norm),
    wxCls: meta.wxCls,
    kinematics,
    palette,
    daylight: kinematics.daylight,
    isDaytime: kinematics.isDaytime,
  };
}
