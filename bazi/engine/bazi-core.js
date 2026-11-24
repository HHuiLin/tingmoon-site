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
// 现在日历、节气、农历、干支、起运、大运这些都交给 tyme4ts（6tail，MIT 协议，见 tyme4ts.js），
// 这个文件只管：把网页传来的出生信息整理成 tyme4ts 要的样子，再把结果整理回原来的格式。
// 十神、藏干两张表和对外的接口沿用 jinchenma94/bazi-skill 的写法，所以上面的版权声明保留。
// 钟表时间一律当北京时间 UTC+8，真太阳时、夏令时在 solar-time.js 里处理，再把结果交给这里。
// 神煞没有移植（白话报告用不上）。

import { SolarDay, SolarTime, SolarTerm, LunarDay, LunarMonth, LunarYear, ChildLimit, Gender, SixtyCycleYear } from "./tyme4ts.js";

export const GAN = "甲乙丙丁戊己庚辛壬癸";
export const ZHI = "子丑寅卯辰巳午未申酉戌亥";
export const GAN_WUXING = "木木火火土土金金水水";
export const ZHI_WUXING = "水土木木土火火土金金土水";

// 一张命盘的摘要：性别和四柱算出的一串字符，同一张命盘永远一样。订单、合盘的“这一对”都绑在它上面。
// 页面和服务器都用这一个函数，两边不会算得不一样。不存生日原文；但四柱能大致对应到出生的两个小时，摘要要当敏感数据保管
export async function chartKeyOf(chart) {
  const p = chart.pillars;
  const text = [chart.sex, ...["year", "month", "day", "hour"].map((k) => (p[k] ? p[k].gan + p[k].zhi : "--"))].join("|");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const DAY_US = 86400e6;
const BJ_OFFSET_US = 8 * 3600e6;

// 地支藏干（本气、中气、余气）。和 tyme4ts 的藏干逐个核对过，一致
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

// tyme4ts 的 SolarTime（北京钟表）→ UTC 微秒
const solarTimeUs = (t) =>
  Date.UTC(t.getYear(), t.getMonth() - 1, t.getDay(), t.getHour(), t.getMinute(), t.getSecond()) * 1000 - BJ_OFFSET_US;
const termUs = (term) => solarTimeUs(term.getJulianDay().getSolarTime());

// ---------------------------------------------------------------------------
// 二十四节气（tyme4ts，精确到秒）
// ---------------------------------------------------------------------------

const termCache = new Map();

/**
 * 某公历年里、太阳到达指定黄经的时刻（UTC 微秒）。立春 = 315°，冬至 = 270°。
 * 只认 15 的整数倍度数。
 */
export function solarTermUs(year, longitude) {
  const key = year + "|" + longitude;
  const hit = termCache.get(key);
  if (hit !== undefined) return hit;
  const idx = (((longitude - 270) % 360) + 360) % 360 / 15;
  if (!Number.isInteger(idx)) throw new Error(`黄经 ${longitude}° 不是节气`);
  const name = SolarTerm.NAMES[idx];
  // tyme4ts 里节气归在哪一年和公历年不一定同号（冬至、小寒），所以三个年份都试，取落在这一公历年里的那个
  for (const y of [year, year - 1, year + 1]) {
    const t = SolarTerm.fromName(y, name).getJulianDay().getSolarTime();
    if (t.getYear() === year) {
      const us = solarTimeUs(t);
      termCache.set(key, us);
      return us;
    }
  }
  throw new Error(`找不到 ${year} 年的${name}`);
}

// ---------------------------------------------------------------------------
// 农历（tyme4ts）
// ---------------------------------------------------------------------------

const LUNAR_FIRST = 1901;
const LUNAR_LAST = 2099;

export function solarToLunar(y, m, d) {
  if (y < LUNAR_FIRST || y > LUNAR_LAST) {
    throw new Error(`${y} 年 ${m} 月 ${d} 日超出了能推算的范围，换一个 ${LUNAR_FIRST}–${LUNAR_LAST} 年之间的日期`);
  }
  const ld = SolarDay.fromYmd(y, m, d).getLunarDay();
  const lm = ld.getLunarMonth();
  const mw = lm.getMonthWithLeap(); // 闰月是负数
  return { year: lm.getLunarYear().getYear(), month: Math.abs(mw), day: ld.getDay(), leap: mw < 0 };
}

export function lunarToSolar(ly, lm, ld, leap = false) {
  const mName = LUNAR_MONTH_NAMES[lm] || lm + "月";
  if (ly < LUNAR_FIRST || ly > LUNAR_LAST) {
    throw new Error(`农历 ${ly} 年超出了能推算的范围，换一个 ${LUNAR_FIRST}–${LUNAR_LAST} 年之间的日期`);
  }
  if (!Number.isInteger(lm) || lm < 1 || lm > 12) throw new Error(`农历 ${ly} 年没有${mName}，换一个日期再排`);
  if (leap && LunarYear.fromYear(ly).getLeapMonth() !== lm) {
    throw new Error(`农历 ${ly} 年没有闰${mName}，取消“闰月”再排`);
  }
  const days = LunarMonth.fromYm(ly, leap ? -lm : lm).getDayCount();
  if (ld < 1 || ld > days) {
    throw new Error(`农历 ${ly} 年${leap ? "闰" : ""}${mName}只有 ${days} 天，换一天再排`);
  }
  const s = LunarDay.fromYmd(ly, leap ? -lm : lm, ld).getSolarDay();
  return { year: s.getYear(), month: s.getMonth(), day: s.getDay() };
}

export function formatLunar({ year, month, day, leap }) {
  return `${year}年${leap ? "闰" : ""}${LUNAR_MONTH_NAMES[month] || month + "月"}${LUNAR_DAY_NAMES[day] || day}`;
}

// ---------------------------------------------------------------------------
// 干支、十神、时辰
// ---------------------------------------------------------------------------

// 某一天（公历）的日柱干支，比如 dayGz(2026, 10, 28) → "戊午"。给“今天”用
export const dayGz = (y, m, d) => SolarTime.fromYmdHms(y, m, d, 12, 0, 0).getSixtyCycleHour().getDay().getName();
// 某一天所在的节气月干支、当下这一候和节气。给“今天”用
export const monthGzOf = (y, m, d) => SolarTime.fromYmdHms(y, m, d, 12, 0, 0).getSixtyCycleHour().getMonth().getName();
export const phenologyOf = (y, m, d) => { const s = SolarDay.fromYmd(y, m, d); return { hou: s.getPhenology().getName(), term: s.getTerm().getName() }; };

export function shishenOf(dayGan, otherGan) {
  const rel = ((Math.floor(otherGan / 2) - Math.floor(dayGan / 2)) % 5 + 5) % 5;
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

export function liunianGz(year) {
  return SixtyCycleYear.fromYear(year).getName().replace("年", "");
}

function canggan(zhi) {
  return CANGGAN[zhi].map((g) => g + GAN_WUXING[GAN.indexOf(g)]);
}

// ---------------------------------------------------------------------------
// 核心排盘
// ---------------------------------------------------------------------------

/**
 * date: { year, month, day } 公历（北京）
 * hour/minute: 北京钟表，可为 null
 * shichen: 只知道时辰时传地支
 * sex: "男" | "女"
 * place: 只用来决定要不要加「校正后可能跨时辰」警告
 * now: { year } 当前年份，用于流年
 * dayHourClock: 可选 { year, month, day, hour, minute }。给了就用它定日柱和时柱
 *   （真太阳时用），年柱、月柱、起运仍按真实时刻。
 *
 * 年柱、月柱按“节”的精确时刻分界；日柱 23:00 起算次日（晚子时）；
 * 起运用 tyme4ts 默认算法：3 天 = 1 岁，1 天 = 4 个月，不足一个月的部分舍去。
 */
export function computeCore({
  date, hour = null, minute = null, second = 0, shichen = null, sex, place = null,
  deceasedYear = null, now, dayHourClock = null,
}) {
  const warnings = [];
  const clockKnown = hour !== null;
  const shichenKnown = Boolean(shichen);

  if (clockKnown) shichen = hourToShichen(hour, minute);
  else if (shichenKnown) [hour, minute] = SHICHEN_MID[shichen];
  else { hour = 12; minute = 0; warnings.push("时辰未知"); }

  // 秒只影响“离节气有几秒”：节气交界那一分钟里出生的人，靠它分清在节前还是节后
  const stdTime = SolarTime.fromYmdHms(date.year, date.month, date.day, hour, minute, clockKnown ? second : 0);
  const birthUs = solarTimeUs(stdTime);

  // 日柱、时柱用的钟表（真太阳时时会和北京钟表不同）
  let localTime = stdTime;
  if (dayHourClock && clockKnown) {
    localTime = SolarTime.fromYmdHms(dayHourClock.year, dayHourClock.month, dayHourClock.day, dayHourClock.hour, dayHourClock.minute, 0);
  }
  const stdChar = stdTime.getSixtyCycleHour().getEightChar();
  const localChar = localTime.getSixtyCycleHour().getEightChar();
  const [yGan, yZhi] = stdChar.getYear().getName();
  const [mGan, mZhi] = stdChar.getMonth().getName();
  const [dGan, dZhi] = localChar.getDay().getName();
  const [hGan, hZhi] = localChar.getHour().getName();

  if (!clockKnown && shichenKnown && shichen === "子") warnings.push("未提供具体时刻，子时按早子时（当日日柱）处理");

  const hourUnknown = !(clockKnown || shichenKnown);
  const localHour = localTime.getHour();
  const zishi = hourUnknown ? "无" : localHour >= 23 ? "夜子时" : localHour === 0 ? "早子时" : "无";
  const dhShichen = hourToShichen(localHour, localTime.getMinute());

  const dayGanI = GAN.indexOf(dGan);
  const pillar = (gan, zhi, isDay) => ({
    gan, zhi,
    shishen: isDay ? "—" : shishenOf(dayGanI, GAN.indexOf(gan)),
    canggan: canggan(zhi),
  });
  const pillars = {
    year: pillar(yGan, yZhi),
    month: pillar(mGan, mZhi),
    day: pillar(dGan, dZhi, true),
    hour: hourUnknown ? null : pillar(hGan, hZhi),
  };

  // 起运、大运
  const limit = ChildLimit.fromSolarTime(stdTime, sex === "男" ? Gender.MAN : Gender.WOMAN);
  const forward = limit.isForward();
  const qy = limit.getYearCount();
  const qm = limit.getMonthCount();

  let prevJie = stdTime.getTerm();
  if (!prevJie.isJie()) prevJie = prevJie.next(-1);
  const nextJie = prevJie.next(2);
  const prevJieUs = termUs(prevJie);
  const nextJieUs = termUs(nextJie);
  const qiyunDays = Math.abs((forward ? nextJieUs : prevJieUs) - birthUs) / DAY_US;

  const dayun = [];
  if (qy > 0 || qm > 0) {
    const preEnd = qm === 0 ? `${qy}岁` : `${qy}岁${qm}个月`;
    dayun.push({ step: "起运前", ages: `0岁-${preEnd}`, gz: mGan + mZhi, xiaoyun: true });
  }
  const startTime = limit.getEndTime(); // 起运的时刻 = 出生 + 起运年月日
  let fortune = limit.getStartDecadeFortune();
  for (let n = 1; n <= 8; n++) {
    // 岁数按虚岁、按起运那天所在的年份算（出生那年算 1 岁）：1999 年出生、2005 年 12 月起运，第一步是 7 岁，之后 17、27……
    const a0 = startTime.getYear() + (n - 1) * 10 - date.year + 1;
    // startYear/Month/Day：这一步大运真正开始的日期（起运日期往后每 10 年一步）；startAge 是那一年的虚岁
    dayun.push({ step: String(n), ages: `${a0}-${a0 + 9}岁`, startAge: a0, startYear: startTime.getYear() + (n - 1) * 10, startMonth: startTime.getMonth(), startDay: startTime.getDay(), gz: fortune.getName() });
    fortune = fortune.next(1);
  }

  // 节气交界 / 立春前后：距节或立春 24 小时内
  if (Math.abs(birthUs - nextJieUs) <= DAY_US) warnings.push("节气交界");
  if (Math.abs(birthUs - prevJieUs) <= DAY_US && !warnings.includes("节气交界")) warnings.push("节气交界");
  for (const yy of [date.year - 1, date.year, date.year + 1]) {
    if (Math.abs(birthUs - solarTermUs(yy, 315)) <= DAY_US) { warnings.push("立春前后"); break; }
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
    lunarText, sex,
    shichen: hourUnknown ? null : dhShichen,
    zishi,
    pillars,
    forward,
    // 起运：几岁几个月（text）、精确到一位小数的岁数（age，3 天折 1 岁）、起运的年月日
    qiyun: { years: qy, months: qm, days: qiyunDays, text: qm ? `${qy}岁${qm}个月` : `${qy}岁`, age: Math.round(qiyunDays / 3 * 10) / 10,
      year: startTime.getYear(), month: startTime.getMonth(), day: startTime.getDay() },
    dayun,
    currentYear: showYear,
    currentGz: liunianGz(showYear),
    warnings,
    hourUnknown,
    yearNum: stdTime.getSixtyCycleHour().getSixtyCycleDay().getSixtyCycleMonth().getSixtyCycleYear().getYear(),
    jieName: prevJie.getName(),
  };
}
