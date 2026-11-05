// 拿 tyme4ts（6tail）直接算出的答案，逐条和网页版 bazi-core.js 对比。
// 排盘的日历、节气、农历、起运、大运都是 bazi-core.js 调 tyme4ts 算的，这个脚本查的是“中间整理那一层”有没有接错：
// 改了 bazi-core.js 或升级了 engine/tyme4ts.js 之后跑一遍。
// 用法：node tools/compare.mjs [随机数种子]
// 不需要装任何东西。对比的写法特意和 bazi-core.js 不同（这里走 LunarHour、SolarDay 这些入口），免得两边错在同一处。

import { computeCore, solarToLunar, lunarToSolar, liunianGz, solarTermUs } from "../engine/bazi-core.js";
import { SolarTime, SolarDay, SolarTerm, LunarMonth, LunarYear, ChildLimit, Gender, SixtyCycleYear } from "../engine/tyme4ts.js";

let seed = Number(process.argv[2]) || 20261104;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const R = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const groups = {}; // 组名 -> { total, ok }
const failures = [];
function check(group, label, got, want) {
  const g = (groups[group] ||= { total: 0, ok: 0 });
  g.total++;
  if (JSON.stringify(got) === JSON.stringify(want)) g.ok++;
  else failures.push({ group, label, got, want });
}

// ---------------------------------------------------------------- 农历：1901–2099 每一天
for (let ms = Date.UTC(1901, 0, 1); ms <= Date.UTC(2099, 11, 31); ms += 86400000) {
  const d = new Date(ms), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
  const ld = SolarDay.fromYmd(y, m, dd).getLunarDay();
  const lm = ld.getLunarMonth();
  const mw = lm.getMonthWithLeap();
  check("公历→农历（每一天）", `${y}-${m}-${dd}`, solarToLunar(y, m, dd),
    { year: lm.getLunarYear().getYear(), month: Math.abs(mw), day: ld.getDay(), leap: mw < 0 });
}
// 农历→公历：每个月初一和月末一天（含闰月），再转回来要回到原处
// 农历 2099 年的年底会落到公历 2100 年，超出引擎的 1901–2099 范围，所以往返只测到 2098
for (let y = 1901; y <= 2098; y++) {
  const leapMonth = LunarYear.fromYear(y).getLeapMonth();
  for (let m = 1; m <= 12; m++) {
    for (const leap of [false, true]) {
      if (leap && leapMonth !== m) {
        let threw = false;
        try { lunarToSolar(y, m, 1, true); } catch { threw = true; }
        check("农历→公历（没有的闰月要报错）", `${y} 闰${m}`, threw, true);
        continue;
      }
      const days = LunarMonth.fromYm(y, leap ? -m : m).getDayCount();
      for (const d of [1, days]) {
        const s = lunarToSolar(y, m, d, leap);
        const back = solarToLunar(s.year, s.month, s.day);
        check("农历→公历→农历（往返）", `${y}${leap ? "闰" : ""}${m}月${d}`, back, { year: y, month: m, day: d, leap });
      }
    }
  }
}

// ---------------------------------------------------------------- 流年、节气时刻
for (let y = 1901; y <= 2099; y++) {
  check("流年干支", String(y), liunianGz(y), SixtyCycleYear.fromYear(y).getName().replace("年", ""));
}
const JIE = [["立春", 315], ["惊蛰", 345], ["清明", 15], ["立夏", 45], ["芒种", 75], ["小暑", 105], ["立秋", 135], ["白露", 165], ["寒露", 195], ["立冬", 225], ["大雪", 255], ["小寒", 285]];
const termUs = (t) => (Date.UTC(t.getYear(), t.getMonth() - 1, t.getDay(), t.getHour(), t.getMinute(), t.getSecond()) - 8 * 3600e3) * 1000;
for (let y = 1901; y <= 2099; y++) {
  for (const [name, lon] of JIE) {
    // 小寒在 1 月、大雪在 12 月：tyme4ts 把它们归的年份和公历年不一定同号，所以逐个年份找落在这一公历年里的
    let want = null;
    for (const yy of [y, y - 1, y + 1]) {
      const t = SolarTerm.fromName(yy, name).getJulianDay().getSolarTime();
      if (t.getYear() === y) { want = termUs(t); break; }
    }
    check("节气时刻（12 个节，精确到秒）", `${y}${name}`, solarTermUs(y, lon), want);
  }
}

// ---------------------------------------------------------------- 排盘
function expected(y, m, d, h, mi, sex) {
  const st = SolarTime.fromYmdHms(y, m, d, h, mi, 0);
  const ec = st.getLunarHour().getEightChar();
  const cl = ChildLimit.fromSolarTime(st, sex === "男" ? Gender.MAN : Gender.WOMAN);
  let df = cl.getStartDecadeFortune();
  const dayun = [];
  for (let i = 0; i < 8; i++) { dayun.push(df.getName()); df = df.next(1); }
  let jie = st.getTerm();
  if (!jie.isJie()) jie = jie.next(-1);
  return {
    pillars: [ec.getYear().getName(), ec.getMonth().getName(), ec.getDay().getName(), ec.getHour().getName()],
    forward: cl.isForward(),
    qiyun: [cl.getYearCount(), cl.getMonthCount()],
    dayun,
    jieName: jie.getName(),
  };
}
function got(y, m, d, h, mi, sex) {
  const r = computeCore({ date: { year: y, month: m, day: d }, hour: h, minute: mi, sex, now: { year: 2026 } });
  const p = r.pillars;
  return {
    pillars: ["year", "month", "day", "hour"].map((k) => p[k].gan + p[k].zhi),
    forward: r.forward,
    qiyun: [r.qiyun.years, r.qiyun.months],
    dayun: r.dayun.filter((x) => !x.xiaoyun).map((x) => x.gz),
    jieName: r.jieName,
  };
}
const sex = () => (rnd() < 0.5 ? "男" : "女");
function run(group, y, m, d, h, mi) {
  const s = sex();
  check(group, `${y}-${m}-${d} ${h}:${mi} ${s}`, got(y, m, d, h, mi, s), expected(y, m, d, h, mi, s));
}
for (let i = 0; i < 20000; i++) run("排盘：随机时间", R(1901, 2099), R(1, 12), R(1, 28), R(0, 23), R(0, 59));
for (let y = 1930; y <= 2080; y++) {
  for (const [name] of JIE) {
    let t = null;
    for (const yy of [y, y - 1, y + 1]) {
      const c = SolarTerm.fromName(yy, name).getJulianDay().getSolarTime();
      if (c.getYear() === y) { t = c; break; }
    }
    for (const dm of [-30, -5, -1, 1, 5, 30]) {
      const q = new Date(Date.UTC(t.getYear(), t.getMonth() - 1, t.getDay(), t.getHour(), t.getMinute() + dm));
      run("排盘：节气前后 1/5/30 分钟", q.getUTCFullYear(), q.getUTCMonth() + 1, q.getUTCDate(), q.getUTCHours(), q.getUTCMinutes());
    }
  }
}
for (let i = 0; i < 3000; i++) {
  const [h, mi] = [[22, 59], [23, 0], [23, 1], [0, 0], [0, 59], [1, 0]][i % 6];
  run("排盘：子时边界", R(1901, 2099), R(1, 12), R(1, 28), h, mi);
}

// ---------------------------------------------------------------- 报告
for (const [k, v] of Object.entries(groups)) console.log(`${k}: ${v.ok}/${v.total} 一致`);
if (failures.length) {
  console.log(`\n不一致 ${failures.length} 条，前 8 条：`);
  for (const f of failures.slice(0, 8)) {
    console.log(`[${f.group}] ${f.label}\n  网页版   ${JSON.stringify(f.got)}\n  tyme4ts ${JSON.stringify(f.want)}`);
  }
  process.exit(1);
}
console.log("\n全部一致 ✅");
