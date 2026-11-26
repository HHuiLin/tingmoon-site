import test from "node:test";
import assert from "node:assert/strict";
import { liuyueOf, monthIndexAt, luckRelations } from "../engine/luck.js";
import { ganzhiRelations } from "../engine/shensha.js";
import { computeCore } from "../engine/bazi-core.js";
import { chartProblem } from "../server/chart-check.js";
import { resultOfChart, repOfChart } from "../engine/pair.js";

const P = (gan, zhi) => ({ gan, zhi });
const near = (key, gz) => ({ key, gan: gz[0], zhi: gz[1] });

test("流月：2026 年 12 个月的干支和节气日期（对照万年历）", () => {
  const got = liuyueOf(2026).map((m) => `${m.term}${m.month}.${m.day}${m.gz}`);
  assert.deepEqual(got, ["立春2.4庚寅", "惊蛰3.5辛卯", "清明4.5壬辰", "立夏5.5癸巳", "芒种6.5甲午", "小暑7.7乙未",
    "立秋8.7丙申", "白露9.7丁酉", "寒露10.8戊戌", "立冬11.7己亥", "大雪12.7庚子", "小寒1.5辛丑"]);
});

test("流月：五虎遁，甲年（2024 甲辰）、己年（2029 己酉）从丙寅起", () => {
  assert.equal(liuyueOf(2024)[0].gz, "丙寅");
  assert.equal(liuyueOf(2029)[0].gz, "丙寅");
});

test("monthIndexAt：节气交接前后一秒分属两个月，立春前不属于这一年", () => {
  const months = liuyueOf(2026);
  const us = (i) => months[i].startUs;
  assert.equal(monthIndexAt(2026, us(0) - 1_000_000), -1);
  assert.equal(monthIndexAt(2026, us(0)), 0);
  assert.equal(monthIndexAt(2026, us(8) - 1_000_000), 7);
  assert.equal(monthIndexAt(2026, us(8)), 8);
  assert.equal(monthIndexAt(2026, liuyueOf(2027)[0].startUs - 1_000_000), 11);
  assert.equal(monthIndexAt(2026, liuyueOf(2027)[0].startUs), -1);
});

test("起运日期：1999-06-18 午时女命，2005-12-05 起运，之后每 10 年一步", () => {
  const r = computeCore({ date: { year: 1999, month: 6, day: 18 }, hour: 12, minute: 0, sex: "女", now: { year: 2026 } });
  const steps = r.dayun.filter((d) => !d.xiaoyun);
  assert.deepEqual([steps[0].startYear, steps[0].startMonth, steps[0].startDay], [2005, 12, 5]);
  assert.deepEqual(steps.slice(0, 3).map((d) => d.startYear), [2005, 2015, 2025]);
  assert.equal(steps.length, 8);
  assert.deepEqual(steps.slice(0, 3).map((d) => d.startAge), [7, 17, 27], "岁数是那一年的虚岁（出生那年算 1 岁），和起运那天所在的年份对得上");
  assert.deepEqual(steps.slice(0, 2).map((d) => d.ages), ["7-16岁", "17-26岁"]);
  assert.equal(r.qiyun.text, "6岁5个月");
  assert.equal(r.qiyun.age, 6.5, "6 岁 5 个月又 19 天，折成一位小数是 6.5 岁");
  assert.deepEqual([r.qiyun.year, r.qiyun.month, r.qiyun.day], [2005, 12, 5]);
});

test("起运岁数：一位小数按 3 天折 1 岁四舍五入（1996-07-20 17:30 女命）", () => {
  const r = computeCore({ date: { year: 1996, month: 7, day: 20 }, hour: 17, minute: 30, sex: "女", now: { year: 2026 } });
  assert.equal(r.qiyun.age, Math.round(r.qiyun.days / 3 * 10) / 10);
  assert.equal(r.dayun.filter((d) => !d.xiaoyun)[0].startAge, r.qiyun.year - 1996 + 1);
});

test("干支关系：冲、合、刑、害、破各举一例，名字用口诀里的写法", () => {
  const kinds = (subject, o) => luckRelations(subject, [o], "午").map((r) => `${r.part}${r.kind}${r.name}`);
  assert.deepEqual(kinds("丙子", near("day", "戊午")), ["支冲子午相冲"]);
  assert.deepEqual(kinds("丁丑", near("day", "壬子")), ["干合丁壬合化木", "支合子丑合土"]);
  assert.deepEqual(kinds("乙寅", near("day", "癸巳")), ["支刑寅巳相刑", "支害寅巳相害"]);
  assert.deepEqual(kinds("丙辰", near("day", "壬辰")), ["干冲丙壬相冲", "支刑辰辰自刑"]);
  assert.deepEqual(kinds("乙卯", near("day", "丙午")), ["支破卯午相破"]);
});

test("干合化不化：看月支五行是不是化出来的那一行", () => {
  const hua = (monthZhi) => luckRelations("丁巳", [near("day", "壬戌")], monthZhi).find((r) => r.kind === "合" && r.part === "干");
  assert.equal(hua("寅").huaOk, true, "寅月属木");
  assert.equal(hua("午").huaOk, false);
});

test("伏吟：和那一柱一模一样；反吟：天干相冲且地支相冲", () => {
  const f = luckRelations("癸未", [near("year", "癸未")], "午").filter((r) => r.part === "柱");
  assert.deepEqual(f.map((r) => r.kind), ["伏吟"]);
  const fan = luckRelations("甲子", [near("year", "庚午")], "午").filter((r) => r.part === "柱");
  assert.deepEqual(fan.map((r) => r.kind), ["反吟"]);
  assert.equal(luckRelations("丙子", [near("year", "戊午")], "午").some((r) => r.kind === "反吟"), false, "只有地支冲、天干不冲，不算反吟");
});

test("三合：必须是这一组带来的；命盘自己原本就凑齐的不算", () => {
  const natal = [near("year", "甲申"), near("month", "戊辰"), near("day", "丙午")];
  const hit = luckRelations("庚子", natal, "辰").filter((r) => r.key === "all");
  assert.deepEqual(hit.map((r) => r.name), ["申子辰三合水局"]);
  const full = [near("year", "甲申"), near("month", "戊子"), near("day", "丙辰")];
  assert.deepEqual(luckRelations("丁未", full, "子").filter((r) => r.key === "all"), [], "命盘里已有申子辰，来一个不属于这个局的字，不会重复报");
});

test("半合：必须有中间那个字", () => {
  const withMid = luckRelations("戊午", [near("year", "甲寅")], "子").filter((r) => r.key === "all");
  assert.deepEqual(withMid.map((r) => r.name), ["寅午半合火局"]);
  const noMid = luckRelations("丙戌", [near("year", "甲寅")], "子").filter((r) => r.key === "all");
  assert.deepEqual(noMid, [], "寅戌缺午，不算");
});

test("四柱互相看和大运看命盘，用的是同一份规则（天干合冲、地支合冲刑害破）", () => {
  const chart = { year: P("甲", "子"), month: P("乙", "丑"), day: P("丙", "寅"), hour: P("丁", "卯") };
  const inChart = ganzhiRelations(chart).filter((r) => r.where === "年月").map((r) => r.name);
  const asLuck = luckRelations("乙丑", [near("year", "甲子")], "丑").map((r) => r.name);
  assert.deepEqual(asLuck.sort(), inChart.sort());
});

const chartOf = (dayun) => ({
  sex: "女", pillars: { year: P("己", "卯"), month: P("庚", "午"), day: P("丙", "辰"), hour: null },
  dayun, birthYear: 1999, currentYear: 2026, currentGz: "丙午",
});
const steps = (extra) => [{ gz: "辛未", startAge: 6 }, { gz: "壬申", startAge: 16 }, { gz: "癸酉", startAge: 26 }].map((d, i) => ({ ...d, ...extra(i) }));

test("发给服务器的命盘：带起运日期、不带都能通过；日期不合理就拒绝", () => {
  assert.equal(chartProblem(chartOf(steps((i) => ({ startYear: 2005 + i * 10, startMonth: 12, startDay: 5 })))), null);
  assert.equal(chartProblem(chartOf(steps(() => ({})))), null);
  assert.equal(chartProblem(chartOf(steps(() => ({ startYear: 2005, startMonth: 13, startDay: 5 })))), "大运不对");
  assert.equal(chartProblem(chartOf(steps(() => ({ startYear: 2005, startMonth: 12, startDay: 0 })))), "大运不对");
  assert.equal(chartProblem(chartOf(steps(() => ({ startYear: 1800, startMonth: 1, startDay: 1 })))), "大运不对");
  assert.equal(chartProblem(chartOf(steps(() => ({ startMonth: 12 })))), "大运不对");
  assert.equal(chartProblem(chartOf(steps(() => ({ startYear: 2005 })))), "大运不对");
});

test("还原命盘：起运日期原样带回，“现在”这一步按真实起运年判断", () => {
  const withDate = chartOf(steps((i) => ({ startYear: 2005 + i * 10, startMonth: 12, startDay: 5 })));
  assert.equal(resultOfChart(withDate).dayun[2].startYear, 2025);
  assert.equal(repOfChart(withDate).nowStep.gz, "癸酉", "2026 年在 2025–2034 里");
  const later = chartOf(steps((i) => ({ startYear: 2007 + i * 10, startMonth: 12, startDay: 5 })));
  assert.equal(repOfChart(later).nowStep.gz, "壬申", "起运日期晚两年（2027 才换到第三步）：现在还在上一步");
  assert.equal(repOfChart(chartOf(steps(() => ({})))).nowStep.gz, "癸酉", "旧版本没带日期：退回整岁算法，2026 年 27 岁在 26–35 里");
});

test("藏干表和 tyme4ts 的藏干逐个一致", async () => {
  const { EarthBranch } = await import("../engine/tyme4ts.js");
  const { CANGGAN, ZHI } = await import("../engine/bazi-core.js");
  for (const z of ZHI) {
    const e = EarthBranch.fromName(z);
    const fromTyme = [e.getHideHeavenStemMain(), e.getHideHeavenStemMiddle(), e.getHideHeavenStemResidual()].filter(Boolean).map((s) => s.getName());
    assert.deepEqual(CANGGAN[z], fromTyme, z);
  }
});

test("tyme4ts 把冬至排进下一年；solarTermUs 仍按公历年找节气", async () => {
  const { SolarTerm } = await import("../engine/tyme4ts.js");
  const { solarTermUs, usToBeijing } = await import("../engine/bazi-core.js");
  assert.equal(SolarTerm.fromName(2026, "冬至").getJulianDay().getSolarTime().getYear(), 2025);
  assert.deepEqual(Object.values(usToBeijing(solarTermUs(2025, 270))).slice(0, 3), [2025, 12, 21]);
  assert.deepEqual(Object.values(usToBeijing(solarTermUs(2026, 285))).slice(0, 3), [2026, 1, 5]);
});

test("节气交界那一分钟里出生：秒分清节前节后（2026 立春 04:02:08）", () => {
  const at = (second) => computeCore({ date: { year: 2026, month: 2, day: 4 }, hour: 4, minute: 2, second, sex: "男", now: { year: 2026 } }).pillars;
  assert.deepEqual([at(7).year.gan + at(7).year.zhi, at(7).month.gan + at(7).month.zhi], ["乙巳", "己丑"]);
  assert.deepEqual([at(9).year.gan + at(9).year.zhi, at(9).month.gan + at(9).month.zhi], ["丙午", "庚寅"]);
});

test("23 点以后出生是夜子时，日柱算第二天", async () => {
  const { dayGz } = await import("../engine/bazi-core.js");
  const r = computeCore({ date: { year: 2026, month: 3, day: 10 }, hour: 23, minute: 30, sex: "男", now: { year: 2026 } });
  assert.equal(r.zishi, "夜子时");
  assert.equal(r.pillars.day.gan + r.pillars.day.zhi, dayGz(2026, 3, 11));
});

test("年柱、月柱按真实时刻，日柱、时柱按出生地真太阳时", async () => {
  const { paiPan } = await import("../engine/bazi.js");
  const { dayGz } = await import("../engine/bazi-core.js");
  const urumqi = { name: "乌鲁木齐", lon: 87.6 };
  const gz = (q) => q.gan + q.zhi;
  const lichun = paiPan({ calendar: "solar", year: 2026, month: 2, day: 4, time: { hour: 4, minute: 10 }, sex: "男", city: urumqi, now: { year: 2026 } });
  assert.ok(lichun.correction.localText < "2026-02-04 04:02", lichun.correction.localText);
  assert.deepEqual([gz(lichun.pillars.year), gz(lichun.pillars.month)], ["丙午", "庚寅"]);
  const pastMidnight = (city) => paiPan({ calendar: "solar", year: 2026, month: 3, day: 10, time: { hour: 0, minute: 30 }, sex: "男", city, now: { year: 2026 } });
  assert.equal(gz(pastMidnight(urumqi).pillars.day), dayGz(2026, 3, 9));
  assert.equal(gz(pastMidnight(null).pillars.day), dayGz(2026, 3, 10));
});

test("流年从立春换：1 月到立春前仍是上一年", async () => {
  const { liunianYearOf } = await import("../engine/bazi.js");
  const { solarTermUs } = await import("../engine/bazi-core.js");
  const lichunMs = solarTermUs(2026, 315) / 1000;
  assert.equal(liunianYearOf(Date.UTC(2026, 0, 15)), 2025);
  assert.equal(liunianYearOf(lichunMs - 1000), 2025);
  assert.equal(liunianYearOf(lichunMs), 2026);
  assert.equal(liunianYearOf(Date.UTC(2025, 11, 31, 17)), 2025);
});

test("出生地时区写成“东 5:30 区”“西 5 区”", async () => {
  const { paiPan } = await import("../engine/bazi.js");
  const note = (tz) => paiPan({ calendar: "solar", year: 1990, month: 3, day: 10, time: { hour: 10, minute: 0 }, sex: "男", tz, now: { year: 2026 } }).notes.join("");
  assert.match(note(5.5), /东 5:30 区/);
  assert.match(note(-5), /西 5 区/);
});

test("中国 1986–1991 年夏令时和 IANA 时区库 Asia/Shanghai 一致", async () => {
  const { removeChinaDst } = await import("../engine/solar-time.js");
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Shanghai", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  const wallOf = (ms) => Object.fromEntries(fmt.formatToParts(new Date(ms)).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
  let checked = 0;
  for (let y = 1985; y <= 1992; y++) {
    for (let ms = Date.UTC(y, 3, 1); ms < Date.UTC(y, 9, 1); ms += 30 * 60e3) {
      const w = wallOf(ms);
      const r = removeChinaDst({ year: w.year, month: w.month, day: w.day, hour: w.hour, minute: w.minute });
      if (r.ambiguous) continue;
      const std = new Date(ms + 8 * 3600e3);
      assert.deepEqual([r.clock.year, r.clock.month, r.clock.day, r.clock.hour, r.clock.minute],
        [std.getUTCFullYear(), std.getUTCMonth() + 1, std.getUTCDate(), std.getUTCHours(), std.getUTCMinutes()], JSON.stringify(w));
      checked++;
    }
  }
  assert.ok(checked > 60000);
});

test("夏令时结束那天重复的 1 小时标成 ambiguous，按夏令时算", async () => {
  const { removeChinaDst } = await import("../engine/solar-time.js");
  const at = (hour, minute) => removeChinaDst({ year: 1991, month: 9, day: 15, hour, minute });
  assert.deepEqual([at(1, 30).dst, at(1, 30).ambiguous, at(1, 30).clock.hour], [true, true, 0]);
  assert.deepEqual([at(0, 30).dst, at(0, 30).ambiguous], [true, false]);
  assert.equal(at(2, 0).dst, false);
});
