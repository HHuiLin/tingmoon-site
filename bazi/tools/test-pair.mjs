// 双人匹配度测试：node --test tools/test-pair.mjs
// 拿一批真实生日两两比，确认每种搭配都出得来、每份结果都有话可说、文字里没有分数和好坏判断。

import { test } from "node:test";
import assert from "node:assert/strict";
import { paiPan } from "../engine/bazi.js";
import { buildReport } from "../engine/report.js";
import { pairMatch, PAIR_TYPES, PAIR_RELATIONS, elementPower, yongshenComplement } from "../engine/pair.js";

const now = { year: 2026 };
const rep = (y, m, d, shichen = null, sex = "女") => {
  const r = paiPan({ calendar: "solar", year: y, month: m, day: d, time: shichen ? { shichen } : null, sex, now });
  return buildReport(r, r.solarDate.year, r.currentYear);
};
// 从 1960 年起每隔 37 天取一天，日柱能把 60 甲子轮遍
const people = Array.from({ length: 120 }, (_, i) => {
  const t = new Date(Date.UTC(1960, 0, 1) + i * 37 * 86400e3);
  return rep(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), i % 3 ? "午" : null, i % 2 ? "男" : "女");
});

test("每对都能比，每份结果都齐全", () => {
  const seen = {};
  for (const a of people) for (const b of people) {
    for (const { value } of PAIR_RELATIONS) {
      const r = pairMatch(a, b, value);
      assert.ok(PAIR_TYPES[r.type], r.type);
      assert.ok(r.good.length >= 1, "至少一条合得来的地方");
      assert.ok(r.rub.length >= 1, `至少一条容易卡住的地方：${r.basis.join("")}`);
      assert.ok(r.tip && r.line && r.name);
      for (const s of [r.line, r.tip, ...r.good, ...r.rub]) {
        assert.doesNotMatch(s, /\d+\s*分|不合适|离婚|分手|克夫|克妻|相克|大凶|undefined|null/, s);
      }
      seen[r.type] = (seen[r.type] || 0) + 1;
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), Object.keys(PAIR_TYPES).sort(), "六种搭配都要出现");
  console.log("各种搭配出现次数", seen);
});

test("你和 TA 对调，搭配类型不变", () => {
  for (const a of people.slice(0, 40)) for (const b of people.slice(0, 40)) {
    assert.equal(pairMatch(a, b).type, pairMatch(b, a).type);
  }
});

test("具体例子：甲和己日主相合", () => {
  // 从样本里找一个甲日、一个己日的人
  const jia = people.find((p) => p.table[2].gan === "甲"), ji = people.find((p) => p.table[2].gan === "己");
  const r = pairMatch(jia, ji, "lover");
  assert.equal(r.type, "he");
  assert.match(r.basis.join(""), /天干五合/);
});

test("不知道时辰也能比，并标出来", () => {
  const r = pairMatch(rep(1990, 5, 1, "午"), rep(1992, 8, 9));
  assert.equal(r.hourUnknown, true);
});

test("五行力量：天干透出升一档，页面不靠这个数字", () => {
  const fake = (share, where) => ({ wuxing: [{ element: "水", share, where }] });
  assert.equal(elementPower(fake(0.22, ["年支「子」"]), "水"), 2);
  assert.equal(elementPower(fake(0.22, ["年干「壬」"]), "水"), 3);
  assert.equal(elementPower(fake(0.15, ["年干「壬」"]), "水"), 2);
  assert.equal(elementPower(fake(0.15, ["年支「子」"]), "水"), 1);
  assert.equal(elementPower(fake(0.28, ["年支「亥」"]), "水"), 3);
  assert.equal(elementPower(fake(0.05, []), "水"), 0);
});

test("喜用互补按力量说人话，对调后方向跟着换", () => {
  let both = 0, mutual = 0, helpYou = 0, strain = 0, needHit = 0, spareHit = 0;
  for (const a of people) for (const b of people) {
    const c = yongshenComplement(a, b);
    const back = yongshenComplement(b, a);
    if (c.skip) {
      assert.equal(c.both, false);
      assert.equal(pairMatch(a, b).good.some((s) => s.includes("被补上")), false);
      continue;
    }
    assert.equal(c.ab, back.ba);
    assert.equal(c.ba, back.ab);
    assert.equal(c.rank == null, false);
    const r = pairMatch(a, b);
    const text = [r.line, r.tip, ...r.good, ...r.rub, ...r.basis].join("");
    assert.doesNotMatch(text, /\d+\s*分|不合适|忌神|相克|大凶/);
    if (c.both) {
      both += 1;
      assert.match(r.good.join(""), /两个人都容易觉得被补上了/);
      if (r.type === "mutual") mutual += 1;
    } else if (c.helpA) {
      helpYou += 1;
      assert.match(r.good.join(""), /你容易觉得踏实/);
    } else if (c.helpB) {
      assert.match(r.good.join(""), /容易觉得踏实/);
      assert.equal(r.good.some((s) => s.includes("你容易觉得踏实")), false);
    }
    if ((c.ab != null && c.ab <= -2) || (c.ba != null && c.ba <= -2)) {
      strain += 1;
      assert.match(r.rub.join(""), /要少靠/);
    }
    if (r.rub.some((s) => s.includes("先不踏实"))) needHit += 1;
    if (r.rub.some((s) => s.includes("日支") && (s.includes("抢着做") || s.includes("容易先累") || s.includes("要少靠")))) spareHit += 1;
  }
  assert.ok(both > 0, "样本里要有两边都补得上的");
  assert.ok(mutual > 0, "日柱没有合、冲时，两边都补得上要能成为互相补位型");
  assert.ok(helpYou > 0, "样本里要有只补一边的");
  assert.ok(strain > 0, "样本里要有要少靠的");
  assert.ok(needHit > 0, "日支相冲，冲到需要的那一支时要写出来");
  assert.ok(spareHit > 0, "日支相冲，冲到要少靠的那一支时要写出来");
});

// ---------------------------------------------------------------------------
// 详细合盘（pairDetail）
// ---------------------------------------------------------------------------
import { pairDetail, pairPeek, pairWeeks, weeksPeek, nayinOf, ganRel, zhiRel } from "../paid/pair-full.js";
import { repOfChart } from "../engine/pair.js";

test("纳音：和常见对照表一致", () => {
  assert.equal(nayinOf("庚", "辰"), "白蜡金");
  assert.equal(nayinOf("甲", "申"), "井泉水");
  assert.equal(nayinOf("甲", "子"), "海中金");
  assert.equal(nayinOf("癸", "亥"), "大海水");
});

test("干支关系：合、冲、生、管、同", () => {
  assert.equal(ganRel("甲", "己").kind, "合");
  assert.equal(ganRel("庚", "甲").kind, "冲");
  assert.deepEqual([ganRel("庚", "癸").kind, ganRel("庚", "癸").dir], ["生", "ab"]);
  assert.deepEqual([ganRel("癸", "庚").kind, ganRel("癸", "庚").dir], ["生", "ba"]);
  assert.equal(ganRel("丙", "庚").kind, "管");
  assert.equal(ganRel("甲", "乙").kind, "同");
  assert.equal(zhiRel("辰", "酉").kind, "合");
  assert.equal(zhiRel("辰", "申").kind, "半合");
  assert.equal(zhiRel("子", "午").kind, "冲");
  assert.equal(zhiRel("卯", "卯").kind, "同");
  assert.equal(zhiRel("午", "申").kind, "管");
  assert.equal(zhiRel("寅", "巳").kind, "刑");
  assert.equal(zhiRel("子", "未").kind, "害");
  assert.equal(zhiRel("午", "卯").kind, "破");
});

// 一张参考合盘（常见 App 截图里的那一对）：男 庚辰 庚辰 癸卯 戊午，女 甲申 癸酉 辛卯 丙申
const chartOf = (sex, y, m, d, h) => ({
  sex, pillars: { year: { gan: y[0], zhi: y[1] }, month: { gan: m[0], zhi: m[1] }, day: { gan: d[0], zhi: d[1] }, hour: h ? { gan: h[0], zhi: h[1] } : null },
  dayun: [{ gz: "辛巳", startAge: 7 }, { gz: "壬午", startAge: 17 }, { gz: "癸未", startAge: 27 }], birthYear: 2000, currentYear: 2026, currentGz: "丙午",
});
test("参考合盘：四柱对比的结果和常见 App 一致", () => {
  const a = repOfChart(chartOf("男", "庚辰", "庚辰", "癸卯", "戊午")), b = repOfChart(chartOf("女", "甲申", "癸酉", "辛卯", "丙申"));
  const r = pairDetail(a, b, "lover", { a: { sex: "男", birthYear: 2000 }, b: { sex: "女", birthYear: 2004 }, now: { year: 2026, month: 11, day: 4 } });
  const p = Object.fromEntries(r.pillars.map((x) => [x.key, x]));
  assert.equal(p.year.ganRel.kind, "冲");   // 庚冲甲
  assert.equal(p.year.zhiRel.kind, "半合"); // 辰申
  assert.equal(p.month.ganRel.kind, "生");  // 庚生癸
  assert.equal(p.month.zhiRel.kind, "合");  // 辰酉六合
  assert.equal(p.day.zhiRel.kind, "同");    // 卯卯
  assert.equal(p.hour.zhiRel.kind, "管");   // 午管申
  const o = Object.fromEntries(r.overview.map((x) => [x.key, x]));
  assert.equal(o["纳音"].a, "白蜡金"); assert.equal(o["纳音"].b, "井泉水");
  assert.equal(o["生肖"].rel.kind, "半合");
  assert.equal(o["日支"].rel.kind, "同");
  assert.equal(r.wuxing.reduce((s, w) => s + w.a, 0), 100);
  assert.equal(r.wuxing.reduce((s, w) => s + w.b, 0), 100);
  assert.equal(r.gods.reduce((s, g) => s + g.a, 0), 100);
});

test("详细合盘：谁照顾谁、谁是谁都有答案，文字里没有分数和好坏", () => {
  let n = 0;
  for (let i = 0; i < people.length; i += 3) for (let j = 1; j < people.length; j += 5) {
    for (const { value } of PAIR_RELATIONS) {
      const r = pairDetail(people[i], people[j], value, { a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 } });
      assert.ok(["a", "a?", "b", "b?", "both"].includes(r.roles.care.who));
      assert.ok(["a", "b", "both"].includes(r.roles.lead.who));
      assert.ok(r.roles.care.text && r.roles.lead.text && r.roles.feel.length === 2 && r.roles.daily.length === 2);
      assert.ok(r.overview.length === 6 && r.pillars.length === 4 && r.wuxing.length === 5 && r.gods.length === 10);
      assert.ok(r.sections.length >= 5 && r.luck.now.length >= 3);
      assert.equal(r.sections.some((s) => s.key === "wuxing"), false, "五行谁补谁不在长文里再写一遍");
      const sha = r.sections.find((s) => s.key === "sha");
      const shaText = sha.paras.join("");
      assert.match(shaText, /你的.+落在 TA /);
      assert.match(shaText, /TA 的.+落在你/);
      for (const key of ["year", "month", "hour"]) {
        const s = r.sections.find((x) => x.key === key);
        if (!s || /没填出生时间/.test(s.paras[0])) continue;
        assert.ok(s.paras.length >= 3, key);
        assert.match(s.paras.join(""), /对你是.+对 TA 是/);
      }
      const mind = r.sections.find((s) => s.key === "mind");
      assert.ok(mind.paras.length >= 3 && /用过头/.test(mind.paras.join("")));
      assert.ok(r.good.length >= 1 && r.rub.length >= 1);
      assert.match(r.tip, /你/);
      assert.match(r.tip, /TA/);
      const all = [r.roles.care.text, r.roles.lead.text, ...r.roles.feel, ...r.roles.daily, ...r.sections.flatMap((s) => s.paras), ...r.good, ...r.rub, r.tip, ...r.luck.now];
      for (const s of all) assert.doesNotMatch(s, /\d+\s*分|不合适|离婚|分手|克夫|克妻|相克|大凶|undefined|null|NaN/, s);
      n++;
    }
  }
  assert.ok(n > 100);
});

test("遮挡只留开头几句，不带后文和每一天", () => {
  const r = pairDetail(people[0], people[1], "lover", { a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 } });
  const p = pairPeek(r);
  const all = r.sections.flatMap((s) => s.paras);
  assert.deepEqual(Object.keys(p), ["lines"]);
  assert.ok(p.lines.length >= 1 && p.lines.length <= 3);
  assert.ok(p.lines[0].length >= 8 && p.lines[0].length < all[0].length && all[0].startsWith(p.lines[0]));
  assert.ok(all.length > p.lines.length);
  assert.equal(p.lines.includes(all.at(-1)), false);
  const w = weeksPeek(pairWeeks(people[0], people[1], "lover", { year: 2026, month: 11, day: 4 }));
  assert.equal(w.length, 3);
  assert.deepEqual(Object.keys(w[0]).sort(), ["label", "read"]);
  assert.equal(typeof w[0].days, "undefined");
  assert.ok(w[0].read.length > 8);
});

test("你和 TA 对调：照顾和拿主意的方向跟着对调", () => {
  const flip = { a: "b", "a?": "b?", b: "a", "b?": "a?", both: "both" };
  for (const a of people.slice(0, 30)) for (const b of people.slice(30, 60)) {
    const x = pairDetail(a, b, "friend"), y = pairDetail(b, a, "friend");
    assert.equal(flip[x.roles.care.who], y.roles.care.who);
    assert.equal(flip[x.roles.lead.who] || x.roles.lead.who, y.roles.lead.who);
  }
});

test("没填出生时间：时柱这一项跳过，并写明", () => {
  const a = repOfChart(chartOf("男", "庚辰", "庚辰", "癸卯", null)), b = repOfChart(chartOf("女", "甲申", "癸酉", "辛卯", "丙申"));
  const r = pairDetail(a, b, "friend");
  assert.equal(r.hourOk, false);
  assert.equal(r.pillars[3].skipped, true);
  assert.ok(r.sections.some((s) => s.key === "hour" && /没填出生时间/.test(s.paras[0])));
});

test("秒：立春那一分钟里，秒能分清节前节后", async () => {
  const { paiPan } = await import("../engine/bazi.js");
  const { solarTermUs } = await import("../engine/bazi-core.js");
  // 找一个立春落在某分钟中段（10–50 秒）的年份：同一分钟里，立春前 5 秒和后 5 秒的年柱要不一样
  for (let year = 2010; year <= 2040; year++) {
    const us = solarTermUs(year, 315), t = new Date(Math.floor((us + 8 * 3600e6) / 1000));
    const sec = t.getUTCSeconds();
    if (sec < 10 || sec > 50) continue;
    const at = (second) => paiPan({ calendar: "solar", year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate(), time: { hour: t.getUTCHours(), minute: t.getUTCMinutes(), second }, sex: "男", city: null, tz: 8 }).pillars.year;
    const before = at(sec - 5), after = at(sec + 5);
    assert.notEqual(before.gan + before.zhi, after.gan + after.zhi, `${year} 年立春前后 5 秒年柱应该不同`);
    return;
  }
  assert.fail("没找到合适的年份");
});

test("近期三周、神煞缘分都有内容，今天在“本周”里", () => {
  const a = repOfChart(chartOf("男", "庚辰", "庚辰", "癸卯", "戊午")), b = repOfChart(chartOf("女", "甲申", "癸酉", "辛卯", "丙申"));
  const r = pairDetail(a, b, "lover", { a: { sex: "男", birthYear: 2000 }, b: { sex: "女", birthYear: 2004 }, now: { year: 2026, month: 11, day: 4 } });
  assert.deepEqual(r.weeks.map((w) => w.label), ["上周", "本周", "下周"]);
  assert.equal(r.weeks[1].range, "11 月 2 日 – 11 月 8 日"); // 2026-11-04 是周三，本周一是 11 月 2 日
  assert.ok(r.weeks.every((w) => w.head && w.tip && w.read && w.days.length === 7 && w.do.length === 2 && w.skip.length === 2));
  assert.ok(r.sections.some((s) => s.key === "sha" && s.paras.length >= 1));
  for (const w of r.weeks) for (const s of [w.head, w.tip, w.read, ...w.notes, ...w.do, ...w.skip, ...w.days.map((d) => d.line)]) assert.doesNotMatch(s, /相克|分手|离婚|凶/);
});

test("说对方的情况时，建议不写成自己的；照顾和推的建议按方向给", () => {
  const relations = PAIR_RELATIONS.map((r) => r.value);
  let directional = 0, taLines = 0;
  for (let i = 0; i < people.length; i++) for (const relation of relations) {
    const a = people[i], b = people[(i + 7) % people.length];
    const d = pairDetail(a, b, relation), back = pairDetail(b, a, relation);
    for (const s of d.rub) {
      if (!/TA ?(容易先不踏实|容易抢着做|容易先累|要少靠)/.test(s) || /你要少靠/.test(s)) continue;
      taLines++;
      assert.doesNotMatch(s, /你说出(不踏实|累|要少靠|耗你)/, s);
    }
    if (d.type === "care" || d.type === "push") {
      directional++;
      assert.notEqual(d.tip, back.tip, `${d.type} ${relation}`);
    }
  }
  assert.ok(taLines > 0 && directional > 0);
});
