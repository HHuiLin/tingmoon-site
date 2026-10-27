// 把出生证上的钟表时间，换成出生地当地的太阳时间（真太阳时）。
// 三步：去掉夏令时 → 按经度差改时间（每差 1 度差 4 分钟）→ 加上均时差（地球公转轨道是椭圆造成的，一年里在 ±16 分钟之间变化）。

// 中国 1986–1991 年全国实行夏令时：这段时间钟表比北京标准时间快 1 小时。
// 起止时刻按北京标准时间，和 IANA 时区库 Asia/Shanghai 一致。
// 1940 年代各地做法不一，这里不处理。
const CHINA_DST = [
  [[1986, 5, 4, 2], [1986, 9, 14, 1]],
  [[1987, 4, 12, 2], [1987, 9, 13, 1]],
  [[1988, 4, 17, 2], [1988, 9, 11, 1]],
  [[1989, 4, 16, 2], [1989, 9, 17, 1]],
  [[1990, 4, 15, 2], [1990, 9, 16, 1]],
  [[1991, 4, 14, 2], [1991, 9, 15, 1]],
];

const toMin = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 60000;

function fromMin(min) {
  const d = new Date(min * 60000);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(),
  };
}

// 钟表时间加减若干分钟（用来换算时区、手动扣夏令时）。
export function shiftMinutes(c, delta) {
  return fromMin(toMin(c.year, c.month, c.day, c.hour, c.minute) + delta);
}

/**
 * 钟表时间 → 北京标准时间。
 * 返回 { clock, dst, ambiguous }：dst 为 true 表示减掉了 1 小时；
 * ambiguous 为 true 表示正好落在夏令时结束那一小时（钟表走了两遍），按夏令时处理。
 */
export function removeChinaDst(c) {
  const wall = toMin(c.year, c.month, c.day, c.hour, c.minute);
  for (const [s, e] of CHINA_DST) {
    const start = toMin(...s);
    const end = toMin(...e);
    const std = wall - 60;
    if (std >= start && std < end) {
      return { clock: fromMin(std), dst: true, ambiguous: wall >= end && wall < end + 60 };
    }
  }
  return { clock: c, dst: false, ambiguous: false };
}

// 均时差（分钟）：真太阳时 − 平太阳时。NOAA 近似式，误差约半分钟。
export function equationOfTime(year, month, day, hour = 12) {
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((Date.UTC(year, month - 1, day) - startOfYear) / 86400000) + 1;
  const daysInYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  const g = (2 * Math.PI / daysInYear) * (dayOfYear - 1 + (hour - 12) / 24);
  return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
}

/**
 * 北京标准时间 + 出生地经度 → 当地真太阳时。
 * 返回 { clock, longitudeMin, eotMin, totalMin }，后三项单位是分钟，方便页面上解释。
 */
export function trueSolarTime(std, longitude) {
  const longitudeMin = (longitude - 120) * 4;
  const eotMin = equationOfTime(std.year, std.month, std.day, std.hour + std.minute / 60);
  const totalMin = longitudeMin + eotMin;
  const local = toMin(std.year, std.month, std.day, std.hour, std.minute) + Math.round(totalMin);
  return { clock: fromMin(local), longitudeMin, eotMin, totalMin };
}
