import { computeCore, lunarToSolar, nearShichenBoundary, solarTermUs, usToBeijing, LICHUN_LONGITUDE } from "./bazi-core.js";
import { removeChinaDst, shiftMinutes, trueSolarTime } from "./solar-time.js";

const pad = (n) => String(n).padStart(2, "0");
const fmtClock = (c) => `${c.year}-${pad(c.month)}-${pad(c.day)} ${pad(c.hour)}:${pad(c.minute)}`;
const BEIJING_TZ = 8;

export function liunianYearOf(ms = Date.now()) {
  const y = usToBeijing(ms * 1000).year;
  return ms * 1000 < solarTermUs(y, LICHUN_LONGITUDE) ? y - 1 : y;
}

function clockWithoutDst(wall, tz, dstAnswer) {
  if (tz === BEIJING_TZ && (dstAnswer === undefined || dstAnswer === null)) return removeChinaDst(wall);
  if (dstAnswer) return { clock: shiftMinutes(wall, -60), dst: true, ambiguous: false };
  return { clock: wall, dst: false, ambiguous: false };
}

function timezoneLabel(tz) {
  const a = Math.abs(tz), h = Math.floor(a), m = Math.round((a - h) * 60);
  return `${tz > 0 ? "东" : "西"} ${h}${m ? ":" + String(m).padStart(2, "0") : ""} 区`;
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

  const tz = input.tz ?? BEIJING_TZ;
  const wall = { ...date, hour: time.hour, minute: time.minute };
  const dst = clockWithoutDst(wall, tz, input.dst);
  const std = tz === BEIJING_TZ ? dst.clock : shiftMinutes(dst.clock, (BEIJING_TZ - tz) * 60);
  if (dst.dst) {
    notes.push(tz === BEIJING_TZ && input.dst === undefined
      ? `${std.year} 年夏天中国实行夏令时，钟表比标准时间快 1 小时，已减去 1 小时。`
      : "按你的确认，出生时钟表拨快了 1 小时（夏令时），已减去 1 小时。");
    if (dst.ambiguous) notes.push("这个时间正好落在夏令时结束那天重复的 1 小时里，这里按夏令时算。如果不对，把出生时间往后改 1 小时再排一次。");
  }
  if (tz !== BEIJING_TZ) notes.push(`出生地在${timezoneLabel(tz)}，已换算成北京时间再排盘。`);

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
