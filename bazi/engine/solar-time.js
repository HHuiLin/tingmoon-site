const CHINA_DST_1986_1991_IN_STANDARD_TIME = [
  [[1986, 5, 4, 2], [1986, 9, 14, 1]],
  [[1987, 4, 12, 2], [1987, 9, 13, 1]],
  [[1988, 4, 17, 2], [1988, 9, 11, 1]],
  [[1989, 4, 16, 2], [1989, 9, 17, 1]],
  [[1990, 4, 15, 2], [1990, 9, 16, 1]],
  [[1991, 4, 14, 2], [1991, 9, 15, 1]],
];

const BEIJING_MERIDIAN = 120;
const MINUTES_PER_DEGREE = 4;

const toMin = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 60000;

function fromMin(min) {
  const d = new Date(min * 60000);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(),
  };
}

export function shiftMinutes(c, delta) {
  return fromMin(toMin(c.year, c.month, c.day, c.hour, c.minute) + delta);
}

export function removeChinaDst(c) {
  const wall = toMin(c.year, c.month, c.day, c.hour, c.minute);
  for (const [s, e] of CHINA_DST_1986_1991_IN_STANDARD_TIME) {
    const start = toMin(...s);
    const end = toMin(...e);
    const std = wall - 60;
    if (std >= start && std < end) {
      return { clock: fromMin(std), dst: true, ambiguous: wall >= end && wall < end + 60 };
    }
  }
  return { clock: c, dst: false, ambiguous: false };
}

export function equationOfTime(year, month, day, hour = 12) {
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((Date.UTC(year, month - 1, day) - startOfYear) / 86400000) + 1;
  const daysInYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  const g = (2 * Math.PI / daysInYear) * (dayOfYear - 1 + (hour - 12) / 24);
  return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
}

export function trueSolarTime(std, longitude) {
  const longitudeMin = (longitude - BEIJING_MERIDIAN) * MINUTES_PER_DEGREE;
  const eotMin = equationOfTime(std.year, std.month, std.day, std.hour + std.minute / 60);
  const totalMin = longitudeMin + eotMin;
  const local = toMin(std.year, std.month, std.day, std.hour, std.minute) + Math.round(totalMin);
  return { clock: fromMin(local), longitudeMin, eotMin, totalMin };
}
