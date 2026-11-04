// 网页用的排盘入口：处理农历输入、夏令时、真太阳时，再交给 bazi-core.js 排盘。
// 口径：年柱、月柱、起运按出生的真实时刻（节气是全国同一时刻）；
//      日柱、时柱按出生地的真太阳时（时辰看的是当地太阳的位置）。

import { computeCore, lunarToSolar, nearShichenBoundary, solarTermUs } from "./bazi-core.js";
import { removeChinaDst, shiftMinutes, trueSolarTime } from "./solar-time.js";

const pad = (n) => String(n).padStart(2, "0");
const fmtClock = (c) => `${c.year}-${pad(c.month)}-${pad(c.day)} ${pad(c.hour)}:${pad(c.minute)}`;

/**
 * input:
 *   calendar: "solar" | "lunar"
 *   year, month, day, leap(农历闰月)
 *   time: { hour, minute } | { shichen: "子" } | null
 *   sex: "男" | "女"
 *   city: { name, lon } | null
 *   now: { year }（不传就按今天算：流年从立春换，1 月 1 日到立春前仍算上一年）
 */
// 今天属于哪一个流年。以前直接用公历年份，每年 1 月到立春前会提前一年显示下一年的流年
export function liunianYearOf(ms = Date.now()) {
  const y = new Date(ms + 8 * 3600e3).getUTCFullYear(); // 按北京时间
  return ms * 1000 < solarTermUs(y, 315) ? y - 1 : y;
}

export function paiPan(input) {
  const now = input.now || { year: liunianYearOf() };
  const notes = [];

  let date = { year: input.year, month: input.month, day: input.day };
  if (input.calendar === "lunar") {
    date = lunarToSolar(input.year, input.month, input.day, Boolean(input.leap));
  }

  const time = input.time || null;
  const hasClock = time && time.hour !== undefined && time.hour !== null;
  let correction = null;

  if (!hasClock) {
    const r = computeCore({ date, shichen: time ? time.shichen : null, sex: input.sex, now });
    if (time && time.shichen && input.city) {
      notes.push("只填了时辰，没有具体几点几分，所以没按出生地校正时间。");
    }
    return { ...r, solarDate: date, correction, notes };
  }

  // 1. 去掉夏令时，并换成北京标准时间
  //    tz：出生地时区（东 8 区填 8，西 5 区填 -5）；dst：用户确认的“当时钟表是否拨快了 1 小时”。
  //    东 8 区且没确认过，就按中国 1986–1991 年夏令时表自动判断。
  const tz = input.tz === undefined || input.tz === null ? 8 : input.tz;
  const wall = { ...date, hour: time.hour, minute: time.minute };
  let dst;
  if (tz === 8 && (input.dst === undefined || input.dst === null)) {
    dst = removeChinaDst(wall);
  } else if (input.dst) {
    dst = { clock: shiftMinutes(wall, -60), dst: true, ambiguous: false };
  } else {
    dst = { clock: wall, dst: false, ambiguous: false };
  }
  const std = tz === 8 ? dst.clock : shiftMinutes(dst.clock, (8 - tz) * 60);
  if (dst.dst) {
    notes.push(tz === 8 && input.dst === undefined
      ? `${std.year} 年夏天中国实行夏令时，钟表比标准时间快 1 小时，已减去 1 小时。`
      : "按你的确认，出生时钟表拨快了 1 小时（夏令时），已减去 1 小时。");
    if (dst.ambiguous) notes.push("这个时间正好落在夏令时结束那天重复的 1 小时里，这里按夏令时算。如果不对，把出生时间往后改 1 小时再排一次。");
  }
  if (tz !== 8) {
    // 半点时区写成“东 5:30 区”，不写“5.5”
    const a = Math.abs(tz), h = Math.floor(a), m = Math.round((a - h) * 60);
    notes.push(`出生地在${tz > 0 ? "东" : "西"} ${h}${m ? ":" + String(m).padStart(2, "0") : ""} 区，已换算成北京时间再排盘。`);
  }

  // 2. 真太阳时
  let local = std;
  if (input.city) {
    const t = trueSolarTime(std, input.city.lon);
    local = t.clock;
    correction = {
      city: input.city.name,
      lon: input.city.lon,
      clockText: fmtClock(wall),
      standardText: fmtClock(std),
      localText: fmtClock(local),
      longitudeMin: t.longitudeMin,
      eotMin: t.eotMin,
      totalMin: t.totalMin,
      dst: dst.dst,
    };
    if (nearShichenBoundary(local.hour, local.minute, 10)) {
      notes.push("校正后的时间离换时辰只差几分钟，出生时间记录差一点，时柱就可能变。");
    }
  }

  const r = computeCore({
    date: { year: std.year, month: std.month, day: std.day },
    hour: std.hour,
    minute: std.minute,
    second: time.second || 0,
    sex: input.sex,
    now,
    dayHourClock: input.city ? local : null,
  });
  return { ...r, solarDate: date, correction, notes };
}
