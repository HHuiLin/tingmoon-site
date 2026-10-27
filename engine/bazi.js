// 网页用的排盘入口：处理农历输入、夏令时、真太阳时，再交给 bazi-core.js 排盘。
// 口径：年柱、月柱、起运按出生的真实时刻（节气是全国同一时刻）；
//      日柱、时柱按出生地的真太阳时（时辰看的是当地太阳的位置）。

import { computeCore, lunarToSolar, nearShichenBoundary } from "./bazi-core.js";
import { removeChinaDst, trueSolarTime } from "./solar-time.js";

const pad = (n) => String(n).padStart(2, "0");
const fmtClock = (c) => `${c.year}-${pad(c.month)}-${pad(c.day)} ${pad(c.hour)}:${pad(c.minute)}`;

/**
 * input:
 *   calendar: "solar" | "lunar"
 *   year, month, day, leap(农历闰月)
 *   time: { hour, minute } | { shichen: "子" } | null
 *   sex: "男" | "女"
 *   city: { name, lon } | null
 *   now: { year }（不传就用当前年份）
 */
export function paiPan(input) {
  const now = input.now || { year: new Date().getFullYear() };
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
      notes.push("只填了时辰，没有具体钟点，所以没做真太阳时校正。");
    }
    return { ...r, solarDate: date, correction, notes };
  }

  // 1. 去掉夏令时
  const wall = { ...date, hour: time.hour, minute: time.minute };
  const dst = removeChinaDst(wall);
  const std = dst.clock;
  if (dst.dst) {
    notes.push(`${std.year} 年夏天中国实行夏令时，钟表比标准时间快 1 小时，已减去 1 小时。`);
    if (dst.ambiguous) notes.push("这个时间正好在夏令时结束那天的重复一小时里，按夏令时算的；如果不对，请减 1 小时再试。");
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
    sex: input.sex,
    now,
    dayHourClock: input.city ? local : null,
  });
  return { ...r, solarDate: date, correction, notes };
}
