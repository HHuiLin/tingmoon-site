// 四柱八字排盘核心：逐段移植自 jinchenma94/bazi-skill 的 scripts/pai_pan.py。
// 这个文件会原样发到网站上（也会打包进试算页），MIT 协议要求副本里带上下面的版权声明和许可全文，别删：
//
// MIT License
//
// Copyright (c) 2025 jinchenma94
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
//
// 这一层和原脚本完全同口径：钟表时间一律当北京时间 UTC+8，不做真太阳时、不做夏令时。
// 真太阳时、夏令时在 solar-time.js 里处理，再把结果交给这里。
// 神煞没有移植（白话报告用不上）。

export const GAN = "甲乙丙丁戊己庚辛壬癸";
export const ZHI = "子丑寅卯辰巳午未申酉戌亥";
export const GAN_WUXING = "木木火火土土金金水水";
export const ZHI_WUXING = "水土木木土火火土金金土水";

const J2000 = 2451545.0;
const UNIX_JD = 2440587.5;
const DAY_US = 86400e6;
const BJ_OFFSET_US = 8 * 3600e6;

// 十二节：黄经、名称、月支下标（寅=2 … 丑=1）
const JIE_DEFS = [
  [315, "立春", 2], [345, "惊蛰", 3], [15, "清明", 4], [45, "立夏", 5],
  [75, "芒种", 6], [105, "小暑", 7], [135, "立秋", 8], [165, "白露", 9],
  [195, "寒露", 10], [225, "立冬", 11], [255, "大雪", 0], [285, "小寒", 1],
];
const ZHONGQI_LONGS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

// 年上起月：寅月天干。甲己丙、乙庚戊、丙辛庚、丁壬壬、戊癸甲
const YUE_GAN_YIN = [2, 4, 6, 8, 0, 2, 4, 6, 8, 0];
// 五鼠遁元：日干 -> 子时天干
const ZI_SHI_GAN = [0, 2, 4, 6, 8, 0, 2, 4, 6, 8];

// 地支藏干（本气、中气、余气）
export const CANGGAN = {
  "子": ["癸"], "丑": ["己", "癸", "辛"], "寅": ["甲", "丙", "戊"], "卯": ["乙"],
  "辰": ["戊", "乙", "癸"], "巳": ["丙", "庚", "戊"], "午": ["丁", "己"], "未": ["己", "丁", "乙"],
  "申": ["庚", "壬", "戊"], "酉": ["辛"], "戌": ["戊", "辛", "丁"], "亥": ["壬", "甲"],
};

// 十神：rel = (他干五行 - 日干五行) % 5；0 同我 / 1 我生 / 2 我克 / 3 克我 / 4 生我
const SHISHEN_SAME = ["比肩", "食神", "偏财", "偏官", "偏印"];
const SHISHEN_DIFF = ["劫财", "伤官", "正财", "正官", "正印"];

// 时辰中点（只知道时辰、没有钟点时用于节气比较与起运）
const SHICHEN_MID = {
  "子": [0, 0], "丑": [2, 0], "寅": [4, 0], "卯": [6, 0], "辰": [8, 0], "巳": [10, 0],
  "午": [12, 0], "未": [14, 0], "申": [16, 0], "酉": [18, 0], "戌": [20, 0], "亥": [22, 0],
};
const SHICHEN_BOUNDARIES_MIN = [60, 180, 300, 420, 540, 660, 780, 900, 1020, 1140, 1260, 1380];

const LUNAR_MONTH_NAMES = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const LUNAR_DAY_NAMES = ["", "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"];

// ---------------------------------------------------------------------------
// 和 Python 一致的取余 / 取整 / 四舍五入
// ---------------------------------------------------------------------------

function pyMod(a, b) {
  let m = a % b;
  if (m !== 0 && (b < 0) !== (m < 0)) m += b;
  return m === 0 ? 0 : m;
}

// Python round()：恰好 .5 时取偶数
function pyRound(x) {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

const rad = (deg) => deg * (Math.PI / 180);

// ---------------------------------------------------------------------------
// 时间：内部一律用「UTC 微秒整数」表示时刻，用「北京日序号」表示日期
// ---------------------------------------------------------------------------

// 北京钟表 → UTC 微秒
export function beijingToUs(year, month, day, hour = 0, minute = 0) {
  return Date.UTC(year, month - 1, day, hour, minute) * 1000 - BJ_OFFSET_US;
}

// UTC 微秒 → 北京钟表各字段
export function usToBeijing(us) {
  const d = new Date(Math.floor((us + BJ_OFFSET_US) / 1000));
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(),
  };
}

// 日序号（1970-01-01 = 0），用于日期加减和比较
export function dayNumber(year, month, day) {
  return Math.round(Date.UTC(year, month - 1, day) / 86400000);
}

export function fromDayNumber(n) {
  const d = new Date(n * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function beijingDayNumberOfUs(us) {
  return Math.floor((us + BJ_OFFSET_US) / DAY_US);
}

function deltaTSeconds(year) {
  const y = year;
  const t = y - 2000.0;
  if (y < 1920) {
    const t1 = y - 1900.0;
    return -2.79 + 1.494119 * t1 - 0.0598939 * t1 ** 2 + 0.0061966 * t1 ** 3 - 0.000197 * t1 ** 4;
  }
  if (y < 1941) {
    const t1 = y - 1920.0;
    return 21.20 + 0.84493 * t1 - 0.076100 * t1 ** 2 + 0.0020936 * t1 ** 3;
  }
  if (y < 1961) {
    const t1 = y - 1950.0;
    return 29.07 + 0.407 * t1 - t1 ** 2 / 233.0 + t1 ** 3 / 2547.0;
  }
  if (y < 1986) {
    const t1 = y - 1975.0;
    return 45.45 + 1.067 * t1 - t1 ** 2 / 260.0 - t1 ** 3 / 718.0;
  }
  if (y < 2005) {
    const t1 = y - 2000.0;
    return 63.86 + 0.3345 * t1 - 0.060374 * t1 ** 2 + 0.0017275 * t1 ** 3
      + 0.000651814 * t1 ** 4 + 0.00002373599 * t1 ** 5;
  }
  if (y < 2050) return 62.92 + 0.32217 * t + 0.005589 * t * t;
  return -20.0 + 32.0 * ((y - 1820.0) / 100.0) ** 2 - 0.5628 * (2150.0 - y);
}

// 力学时 JD → UTC 微秒
function jdTtToUs(jdTt) {
  const year = 2000.0 + (jdTt - J2000) / 365.242189;
  const utcJd = jdTt - deltaTSeconds(year) / 86400.0;
  return Math.round((utcJd - UNIX_JD) * 86400.0 * 1e6);
}

function jdn(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4)
    - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

// ---------------------------------------------------------------------------
// 太阳视黄经 / 二十四节气
// ---------------------------------------------------------------------------

function sunApparentLongitude(jdTt) {
  const T = (jdTt - J2000) / 36525.0;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const mr = rad(M);
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(mr)
    + (0.019993 - 0.000101 * T) * Math.sin(2.0 * mr)
    + 0.000289 * Math.sin(3.0 * mr);
  const omega = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  return pyMod(lam, 360.0);
}

function lonDelta(actual, target) {
  return pyMod(actual - target + 180.0, 360.0) - 180.0;
}

const termCache = new Map();

// 给定公历年、目标黄经，返回该年对应定气的 TT 儒略日（立春 = 315°）
function solarTermJd(year, longitude) {
  const key = year + "|" + longitude;
  const hit = termCache.get(key);
  if (hit !== undefined) return hit;
  const lon = pyMod(longitude, 360.0);
  const deltaLon = pyMod(lon - 280.46646, 360.0);
  const jd0 = J2000 + (year - 2000) * 365.242189 + deltaLon / 0.98564736;
  let lo = jd0 - 8.0;
  let hi = jd0 + 8.0;
  for (let i = 0; i < 52; i++) {
    const mid = (lo + hi) / 2.0;
    if (lonDelta(sunApparentLongitude(mid), lon) < 0) lo = mid;
    else hi = mid;
  }
  const out = (lo + hi) / 2.0;
  termCache.set(key, out);
  return out;
}

export function solarTermUs(year, longitude) {
  return jdTtToUs(solarTermJd(year, longitude));
}

// year-1 … year+1 的十二节，按时间排序
function jieEventsAround(year) {
  const events = [];
  for (const y of [year - 1, year, year + 1]) {
    for (const [lon, name, zhiI] of JIE_DEFS) {
      events.push({ us: solarTermUs(y, lon), name, zhiI, lon, year: y });
    }
  }
  events.sort((a, b) => a.us - b.us);
  return events;
}

// ---------------------------------------------------------------------------
// 定朔（Meeus 第 49 章）
// ---------------------------------------------------------------------------

const NM_COEF = [-0.40720, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208, -0.00111, -0.00057,
  0.00056, -0.00042, 0.00042, 0.00038, -0.00024, -0.00017, -0.00007, 0.00004, 0.00004, 0.00003,
  0.00003, -0.00003, 0.00003, -0.00002, -0.00002, 0.00002];
// 每一项乘 E 的次数
const NM_EPOW = [0, 1, 0, 0, 1, 1, 2, 0, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const NM_AC = [325, 165, 164, 126, 110, 62, 60, 56, 47, 42, 40, 37, 35, 23];

function newMoonJde(k) {
  const T = k / 1236.85;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T
    - 0.000000150 * T * T * T + 0.00000000073 * T * T * T * T;
  const E = 1.0 - 0.002516 * T - 0.0000074 * T * T;
  const M = rad(2.5534 + 29.10535670 * k - 0.0000014 * T * T - 0.00000011 * T * T * T);
  const Mp = rad(201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T * T * T
    - 0.000000058 * T * T * T * T);
  const F = rad(160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T * T * T
    + 0.000000011 * T * T * T * T);
  const omega = rad(124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T * T * T);
  const args = [Mp, M, 2 * Mp, 2 * F, Mp - M, Mp + M, 2 * M, Mp - 2 * F, Mp + 2 * F, 2 * Mp + M,
    3 * Mp, M + 2 * F, M - 2 * F, 2 * Mp - M, omega, Mp + 2 * M, 2 * Mp - 2 * F, 3 * M,
    Mp + M - 2 * F, 2 * Mp + 2 * F, Mp + M + 2 * F, Mp - M + 2 * F, Mp - M - 2 * F, 3 * Mp + M, 4 * Mp];
  let s = 0;
  for (let i = 0; i < args.length; i++) {
    const c = NM_EPOW[i] === 0 ? NM_COEF[i] : NM_EPOW[i] === 1 ? NM_COEF[i] * E : NM_COEF[i] * E * E;
    s += c * Math.sin(args[i]);
  }
  jde += s;
  const A = [
    299.77 + 0.107408 * k - 0.009173 * T * T, 251.88 + 0.016321 * k, 251.83 + 26.651886 * k,
    349.42 + 36.412478 * k, 84.66 + 18.206239 * k, 141.74 + 53.303771 * k, 207.14 + 2.453732 * k,
    154.84 + 7.306860 * k, 34.52 + 27.261239 * k, 207.19 + 0.121824 * k, 291.34 + 1.844379 * k,
    161.72 + 24.198154 * k, 239.56 + 25.513099 * k, 331.55 + 3.592518 * k,
  ];
  let s2 = 0;
  for (let i = 0; i < A.length; i++) s2 += NM_AC[i] * 1e-6 * Math.sin(rad(A[i]));
  return jde + s2;
}

function lastNewMoonKOnOrBefore(jdTt) {
  let k = Math.round((jdTt - 2451550.09766) / 29.530588861);
  while (newMoonJde(k) > jdTt) k -= 1;
  while (newMoonJde(k + 1) <= jdTt) k += 1;
  return k;
}

// ---------------------------------------------------------------------------
// 农历（冬至所在月为十一月，无中气之月为闰月）
// ---------------------------------------------------------------------------

const lunarCache = new Map();

function lunarMonthsBetweenDongzhi(y) {
  const hit = lunarCache.get(y);
  if (hit) return hit;
  const dz0 = solarTermJd(y, 270);
  const dz1 = solarTermJd(y + 1, 270);
  const k0 = lastNewMoonKOnOrBefore(dz0);
  const k1 = lastNewMoonKOnOrBefore(dz1);
  const moons = [];
  for (let k = k0; k <= k1; k++) moons.push(newMoonJde(k));
  const n = moons.length - 1;
  const zhong = [];
  for (const yy of [y - 1, y, y + 1]) for (const lon of ZHONGQI_LONGS) zhong.push(solarTermJd(yy, lon));
  let leapIndex = null;
  if (n === 13) {
    for (let i = 0; i < n; i++) {
      if (!zhong.some((z) => moons[i] <= z && z < moons[i + 1])) { leapIndex = i; break; }
    }
  }
  const months = [];
  let monthNum = 11;
  let lunarYear = y;
  for (let i = 0; i < n; i++) {
    const isLeap = leapIndex !== null && i === leapIndex;
    if (i > 0 && !isLeap) {
      monthNum += 1;
      if (monthNum === 13) { monthNum = 1; lunarYear = y + 1; }
    }
    const start = beijingDayNumberOfUs(jdTtToUs(moons[i]));
    const next = beijingDayNumberOfUs(jdTtToUs(moons[i + 1]));
    months.push({ year: lunarYear, month: monthNum, leap: isLeap, start, days: next - start });
  }
  lunarCache.set(y, months);
  return months;
}

export function solarToLunar(y, m, d) {
  const target = dayNumber(y, m, d);
  let months = [...lunarMonthsBetweenDongzhi(y - 1), ...lunarMonthsBetweenDongzhi(y)];
  if (y - 1 >= 1890) months = [...lunarMonthsBetweenDongzhi(y - 2), ...months];
  for (const info of months) {
    if (info.start <= target && target < info.start + info.days) {
      return { year: info.year, month: info.month, day: target - info.start + 1, leap: info.leap };
    }
  }
  throw new Error(`${y} 年 ${m} 月 ${d} 日超出了能推算的范围，换一个 1901–2099 年之间的日期`);
}

export function lunarToSolar(ly, lm, ld, leap = false) {
  const months = [...lunarMonthsBetweenDongzhi(ly - 1), ...lunarMonthsBetweenDongzhi(ly)];
  const found = months.find((i) => i.year === ly && i.month === lm && i.leap === Boolean(leap));
  const mName = LUNAR_MONTH_NAMES[lm] || lm + "月";
  if (!found) {
    throw new Error(leap ? `农历 ${ly} 年没有闰${mName}，取消“闰月”再排` : `农历 ${ly} 年没有${mName}，换一个日期再排`);
  }
  if (ld < 1 || ld > found.days) {
    throw new Error(`农历 ${ly} 年${leap ? "闰" : ""}${mName}只有 ${found.days} 天，换一天再排`);
  }
  return fromDayNumber(found.start + ld - 1);
}

export function formatLunar({ year, month, day, leap }) {
  return `${year}年${leap ? "闰" : ""}${LUNAR_MONTH_NAMES[month] || month + "月"}${LUNAR_DAY_NAMES[day] || day}`;
}

// ---------------------------------------------------------------------------
// 干支 / 十神 / 藏干
// ---------------------------------------------------------------------------

function gzFromIndex(idx) {
  const i = pyMod(idx, 60);
  return [GAN[i % 10], ZHI[i % 12]];
}

const yearGzIndex = (year) => pyMod(year - 4, 60);
const dayGzIndex = (y, m, d) => pyMod(jdn(y, m, d) + 49, 60);
// 某一天（公历）的日柱干支，比如 dayGz(2026, 10, 28) → "戊午"。给“今天”用
export const dayGz = (y, m, d) => gzFromIndex(dayGzIndex(y, m, d)).join("");

export function shishenOf(dayGan, otherGan) {
  const rel = pyMod(Math.floor(otherGan / 2) - Math.floor(dayGan / 2), 5);
  return dayGan % 2 === otherGan % 2 ? SHISHEN_SAME[rel] : SHISHEN_DIFF[rel];
}

export function hourToShichen(hour, minute) {
  const total = hour * 60 + minute;
  if (total >= 23 * 60 || total < 60) return "子";
  return ZHI[Math.floor((hour + 1) / 2) % 12];
}

export function nearShichenBoundary(hour, minute, within = 15) {
  const total = hour * 60 + minute;
  return SHICHEN_BOUNDARIES_MIN.some((b) => Math.abs(total - b) <= within);
}

// ---------------------------------------------------------------------------
// 排盘
// ---------------------------------------------------------------------------

function resolveYearPillar(birthUs, calYear) {
  const lichun = solarTermUs(calYear, 315);
  const yearNum = birthUs >= lichun ? calYear : calYear - 1;
  const [gan, zhi] = gzFromIndex(yearGzIndex(yearNum));
  return { yearNum, gan, zhi, lichun };
}

function resolveMonthPillar(birthUs, calYear, yearGan) {
  const events = jieEventsAround(calYear);
  let current = null;
  let nextJie = null;
  let prevJie = null;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.us <= birthUs) current = ev;
    else if (nextJie === null) {
      nextJie = ev;
      if (i >= 1) prevJie = events[i - 1];
      break;
    }
  }
  if (current === null) throw new Error("找不到出生时刻之前的节气");
  if (prevJie === null) {
    prevJie = current;
    nextJie = jieEventsAround(calYear + 1).find((ev) => ev.us > birthUs) || null;
  }
  const step = pyMod(current.zhiI - 2, 12);
  return {
    gan: GAN[(YUE_GAN_YIN[yearGan] + step) % 10],
    zhi: ZHI[current.zhiI],
    jieName: current.name,
    prevJie, nextJie,
  };
}

// 早晚子时日界：23:00 起（含）用次日日柱
function resolveDayPillar(date, hour) {
  let used = dayNumber(date.year, date.month, date.day);
  let zishi = "无";
  if (hour !== null) {
    if (hour >= 23) { used += 1; zishi = "夜子时"; }
    else if (hour === 0) zishi = "早子时";
  }
  const u = fromDayNumber(used);
  const [gan, zhi] = gzFromIndex(dayGzIndex(u.year, u.month, u.day));
  return { gan, zhi, used: u, zishi };
}

function resolveHourPillar(dayGan, shichen) {
  const zhiI = ZHI.indexOf(shichen);
  return [GAN[(ZI_SHI_GAN[dayGan] + zhiI) % 10], ZHI[zhiI]];
}

// 天数 ÷ 3 = 岁；余 1 天≈4 个月，余 2 天≈8 个月；不足一天按比例折月
export function qiyunFromDays(days) {
  days = Math.abs(days);
  const whole = Math.trunc(days);
  const frac = days - whole;
  let years = Math.floor(whole / 3);
  const rem = whole % 3;
  let months = rem * 4 + pyRound(frac * 4);
  if (months >= 12) { years += Math.floor(months / 12); months %= 12; }
  return [years, months];
}

function buildDayun(monthGan, monthZhi, forward, qy, qm, steps = 8) {
  let gi = GAN.indexOf(monthGan);
  let zi = ZHI.indexOf(monthZhi);
  const delta = forward ? 1 : -1;
  const rows = [];
  if (qy > 0 || qm > 0) {
    const preEnd = qm === 0 ? `${qy}岁` : `${qy}岁${qm}个月`;
    rows.push({ step: "起运前", ages: `0岁-${preEnd}`, gz: monthGan + monthZhi, xiaoyun: true });
  }
  for (let n = 1; n <= steps; n++) {
    gi = pyMod(gi + delta, 10);
    zi = pyMod(zi + delta, 12);
    const a0 = qy + (n - 1) * 10;
    rows.push({ step: String(n), ages: `${a0}-${a0 + 9}岁`, startAge: a0, gz: GAN[gi] + ZHI[zi] });
  }
  return rows;
}

export function liunianGz(year) {
  return gzFromIndex(yearGzIndex(year)).join("");
}

function canggan(zhi) {
  return CANGGAN[zhi].map((g) => g + GAN_WUXING[GAN.indexOf(g)]);
}

/**
 * 核心排盘，和 pai_pan.py 的 compute() 同口径。
 * date: { year, month, day } 公历（北京）
 * hour/minute: 北京钟表，可为 null
 * shichen: 只知道时辰时传地支
 * sex: "男" | "女"
 * place: 只用来决定要不要加「校正后可能跨时辰」警告（和原脚本一致）
 * now: { year } 当前年份，用于流年
 * dayHourClock: 可选 { year, month, day, hour, minute }。给了就用它定日柱和时柱
 *   （真太阳时用），年柱、月柱、起运仍按真实时刻；不给时和原脚本完全一致。
 */
export function computeCore({
  date, hour = null, minute = null, shichen = null, sex, place = null,
  deceasedYear = null, now, dayHourClock = null,
}) {
  const warnings = [];
  const clockKnown = hour !== null;
  const shichenKnown = Boolean(shichen);

  if (clockKnown) shichen = hourToShichen(hour, minute);
  else if (shichenKnown) [hour, minute] = SHICHEN_MID[shichen];
  else { hour = 12; minute = 0; warnings.push("时辰未知"); }

  const birthUs = beijingToUs(date.year, date.month, date.day, hour, minute);
  const y = resolveYearPillar(birthUs, date.year);
  const m = resolveMonthPillar(birthUs, date.year, GAN.indexOf(y.gan));

  // 日柱、时柱用的钟表（真太阳时时会和北京钟表不同）
  let dhDate = date;
  let dhHour = hour;
  let dhShichen = shichen;
  if (dayHourClock && clockKnown) {
    dhDate = { year: dayHourClock.year, month: dayHourClock.month, day: dayHourClock.day };
    dhHour = dayHourClock.hour;
    dhShichen = hourToShichen(dayHourClock.hour, dayHourClock.minute);
  }

  let d;
  if (clockKnown) d = resolveDayPillar(dhDate, dhHour);
  else if (shichenKnown && shichen === "子") {
    d = resolveDayPillar(date, 0);
    warnings.push("未提供具体时刻，子时按早子时（当日日柱）处理");
  } else d = resolveDayPillar(date, null);

  const hourUnknown = !(clockKnown || shichenKnown);
  let hGan = null;
  let hZhi = null;
  let zishi = d.zishi;
  if (!hourUnknown) [hGan, hZhi] = resolveHourPillar(GAN.indexOf(d.gan), dhShichen);
  else zishi = "无";

  const dayGanI = GAN.indexOf(d.gan);
  const pillar = (gan, zhi, isDay) => ({
    gan, zhi,
    shishen: isDay ? "—" : shishenOf(dayGanI, GAN.indexOf(gan)),
    canggan: canggan(zhi),
  });
  const pillars = {
    year: pillar(y.gan, y.zhi),
    month: pillar(m.gan, m.zhi),
    day: pillar(d.gan, d.zhi, true),
    hour: hourUnknown ? null : pillar(hGan, hZhi),
  };

  const yangYear = GAN.indexOf(y.gan) % 2 === 0;
  const forward = sex === "男" ? yangYear : !yangYear;
  const jieForQiyun = forward ? m.nextJie : m.prevJie;
  if (!jieForQiyun) throw new Error("无法定位起运所用的节");
  const qiyunDays = Math.abs(jieForQiyun.us - birthUs) / DAY_US;
  const [qy, qm] = qiyunFromDays(qiyunDays);
  const dayun = buildDayun(m.gan, m.zhi, forward, qy, qm);

  // 节气交界 / 立春前后：距节或立春 24 小时内
  if (m.nextJie && Math.abs(birthUs - m.nextJie.us) <= DAY_US) warnings.push("节气交界");
  if (Math.abs(birthUs - m.prevJie.us) <= DAY_US && !warnings.includes("节气交界")) warnings.push("节气交界");
  if (Math.abs(birthUs - y.lichun) <= DAY_US) warnings.push("立春前后");
  else {
    for (const yy of [date.year - 1, date.year + 1]) {
      if (Math.abs(birthUs - solarTermUs(yy, 315)) <= DAY_US) { warnings.push("立春前后"); break; }
    }
  }

  if (place && clockKnown && nearShichenBoundary(hour, minute)) warnings.push("校正后可能跨时辰");

  const showYear = deceasedYear !== null ? deceasedYear : now.year;
  let lunarText;
  try {
    lunarText = formatLunar(solarToLunar(date.year, date.month, date.day));
  } catch (e) {
    lunarText = "未知";
    warnings.push(e.message);
  }

  return {
    lunarText,
    shichen: hourUnknown ? null : dhShichen,
    zishi,
    pillars,
    forward,
    qiyun: { years: qy, months: qm, days: qiyunDays, text: qm ? `${qy}岁${qm}个月` : `${qy}岁` },
    dayun,
    currentYear: showYear,
    currentGz: liunianGz(showYear),
    warnings,
    hourUnknown,
    yearNum: y.yearNum,
    jieName: m.jieName,
  };
}
