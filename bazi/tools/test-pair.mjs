import { test } from "node:test";
import assert from "node:assert/strict";
import { paiPan } from "../engine/bazi.js";
import { buildReport } from "../engine/report.js";
import { pairMatch, PAIR_TYPES, PAIR_RELATIONS, elementPower, yongshenComplement } from "../engine/pair.js";
import * as PAIR_ENGINE from "../engine/pair.js";
import { pairDetail, pairPeek, pairChars, pairWeeks, weeksPeek, nayinOf, ganRel, zhiRel } from "../paid/pair-full.js";
import { repOfChart } from "../engine/pair.js";
import { LAYERS } from "../paid/content/index.js";
import { GAN } from "../engine/bazi-core.js";
import { dayRelation } from "../engine/pair.js";

const now = { year: 2026 };
const rep = (y, m, d, shichen = null, sex = "女") => {
  const r = paiPan({ calendar: "solar", year: y, month: m, day: d, time: shichen ? { shichen } : null, sex, now });
  return buildReport(r, r.solarDate.year, r.currentYear);
};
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
      assert.ok(r.line);
      assert.equal(r.tip, "");
      assert.equal(r.name, undefined, "搭配不再有“某某型”的名字");
      assert.doesNotMatch(r.line, /日主|日支|五行|命盘/, "一句话写相处的样子，不复述规则");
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
    if (r.rub.some((s) => s.includes("会先想一想"))) needHit += 1;
    if (r.rub.some((s) => s.includes("日支") && (s.includes("常先动手") || s.includes("先落到") || s.includes("要少靠")))) spareHit += 1;
  }
  assert.ok(both > 0, "样本里要有两边都补得上的");
  assert.ok(mutual > 0, "日柱没有合、冲时，两边都补得上要能成为互相补位型");
  assert.ok(helpYou > 0, "样本里要有只补一边的");
  assert.ok(strain > 0, "样本里要有要少靠的");
  assert.ok(needHit > 0, "日支相冲，冲到需要的那一支时要写出来");
  assert.ok(spareHit > 0, "日支相冲，冲到要少靠的那一支时要写出来");
});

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

const chartOf = (sex, y, m, d, h) => ({
  sex, pillars: { year: { gan: y[0], zhi: y[1] }, month: { gan: m[0], zhi: m[1] }, day: { gan: d[0], zhi: d[1] }, hour: h ? { gan: h[0], zhi: h[1] } : null },
  dayun: [{ gz: "辛巳", startAge: 7 }, { gz: "壬午", startAge: 17 }, { gz: "癸未", startAge: 27 }], birthYear: 2000, currentYear: 2026, currentGz: "丙午",
});
test("参考合盘：四柱对比的结果和常见 App 一致", () => {
  const a = repOfChart(chartOf("男", "庚辰", "庚辰", "癸卯", "戊午")), b = repOfChart(chartOf("女", "甲申", "癸酉", "辛卯", "丙申"));
  const r = pairDetail(a, b, "lover", { a: { sex: "男", birthYear: 2000 }, b: { sex: "女", birthYear: 2004 }, now: { year: 2026, month: 11, day: 4 } });
  const p = Object.fromEntries(r.pillars.map((x) => [x.key, x]));
  assert.equal(p.year.ganRel.kind, "冲", "庚冲甲");
  assert.equal(p.year.zhiRel.kind, "半合", "辰申");
  assert.equal(p.month.ganRel.kind, "生", "庚生癸");
  assert.equal(p.month.zhiRel.kind, "合", "辰酉六合");
  assert.equal(p.day.zhiRel.kind, "同", "卯卯");
  assert.equal(p.hour.zhiRel.kind, "管", "午管申");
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
      assert.ok(r.sections.length >= 5 && r.luck.now.length >= 2, "两步大运加 0 到 3 个年份");
      assert.equal(r.sections.some((s) => s.key === "wuxing"), false, "五行谁补谁不在长文里再写一遍");
      const sha = r.sections.find((s) => s.key === "sha");
      const shaText = sha.paras.join("");
      assert.match(shaText, /你的.+落在 TA /);
      assert.match(shaText, /TA 的.+落在你/);
      for (const key of ["year", "month", "hour"]) {
        const s = r.sections.find((x) => x.key === key);
        if (!s || /没填出生时间/.test(s.paras[0])) continue;
        assert.ok(s.paras.length >= 1, key);
        assert.doesNotMatch(s.paras.join(""), /托着|定方向/, "照顾和拿主意的方向只在“谁照顾谁、谁拿主意”里讲");
        assert.match(s.paras.join(""), /对你(来说)?是.+(对 TA (来说)?是|反过来，你的.柱对 TA 也是)/, "三柱的十神两个方向各一段；同一个十神只写一段，另一个方向写“反过来”");
      }
      const mind = r.sections.find((s) => s.key === "mind");
      assert.ok(mind.paras.length >= 2 && /用过头/.test(mind.paras.join("")) && mind.paras.every((p) => !/^(你|TA ?)(最重的|其次)是[^。]+。$/.test(p)));
      assert.deepEqual([r.good, r.rub], [[], []], "合得来、容易卡住不放进付费全文，依据各归一节");
      assert.equal(r.tip, "");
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
  assert.deepEqual(Object.keys(p), ["lines", "size", "titles"], "遮挡只带开头、字数和小标题，不带正文");
  assert.deepEqual(p.titles, [...r.sections, ...(r.scenes || [])].map((s) => s.title), "小标题和付费后一致");
  assert.ok(p.titles.length >= 5 && p.titles.every((t) => typeof t === "string" && t.length <= 20));
  assert.equal(p.size.pair, pairChars(r));
  assert.ok(p.size.pair > 1000, `字数 ${p.size.pair}`);
  assert.ok(p.lines.length >= 1 && p.lines.length <= 3);
  assert.ok(all[0].includes(p.lines[0]) && !all[0].startsWith(p.lines[0]), `试读接着第一章往下取，跳过免费页写过的日主那一句：${p.lines[0]}`);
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

test("秒：立春落在某分钟中段（10–50 秒）的年份，同一分钟里立春前后 5 秒的年柱不同", async () => {
  const { paiPan } = await import("../engine/bazi.js");
  const { solarTermUs } = await import("../engine/bazi-core.js");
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
  assert.equal(r.weeks[1].range, "11 月 2 日 – 11 月 8 日", "2026-11-04 是周三，本周一是 11 月 2 日");
  assert.ok(r.weeks.every((w) => w.head && w.tip && w.read && w.days.length === 7 && w.do.length === 2 && w.skip.length === 2));
  assert.ok(r.sections.some((s) => s.key === "sha" && s.paras.length >= 1));
  for (const w of r.weeks) for (const s of [w.head, w.tip, w.read, ...w.notes, ...w.do, ...w.skip, ...w.days.map((d) => d.line)]) assert.doesNotMatch(s, /相克|分手|离婚|凶/);
});

test("说对方的情况时，建议不写成自己的；照顾和推的建议按方向给", () => {
  const relations = PAIR_RELATIONS.map((r) => r.value);
  let directional = 0, taLines = 0;
  for (let i = 0; i < people.length; i++) for (const relation of relations) {
    const a = people[i], b = people[(i + 7) % people.length];
    const d = pairMatch(a, b, relation), back = pairMatch(b, a, relation);
    for (const s of d.rub) {
      if (!/TA 这边会先想一想|TA 常先动手|先落到 TA 这里|TA 要少靠/.test(s) || /你要少靠/.test(s)) continue;
      taLines++;
      assert.doesNotMatch(s, /你说出(在想的|先落到你这里|要少靠|耗你)/, s);
    }
    if (d.type === "care" || d.type === "push") {
      directional++;
      assert.notEqual(d.good.join("\n"), back.good.join("\n"), `${d.type} ${relation}`);
    }
  }
  assert.ok(taLines > 0 && directional > 0);
});

test("合盘素材：每个天干搭配、每柱每个十神、每个关系每个搭配都有文字", () => {
  const ids = new Set(Object.values(LAYERS).flatMap((l) => l.entries.map((e) => e.id)));
  let n = 0;
  for (let i = 0; i < 10; i++) for (let j = i; j < 10; j++) { assert.ok(ids.has(`pair.rizhu2.${GAN[i]}${GAN[j]}`), `${GAN[i]}${GAN[j]}`); n++; }
  assert.equal(n, 55);
  for (const p of ["年柱", "月柱", "时柱"]) for (const g of ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印"]) assert.ok(ids.has(`pair.zhu.${p}.${g}`), `${p}${g}`);
  for (const r of ["lover", "friend", "family", "work"]) for (const t of Object.keys(PAIR_TYPES)) for (const k of [1, 2]) assert.ok(ids.has(`pair.scene.${r}.${t}.${k}`), `${r}.${t}.${k}`);
  for (const e of LAYERS.pairReason.entries.filter((x) => x.id.startsWith("pair.rizhu2."))) {
    const same = e.id.slice(-2)[0] === e.id.slice(-1);
    assert.equal(e.body.includes("{X}"), !same, `${e.id}：同一天干不带 {X}，其余都带`);
    assert.equal(e.body.startsWith("你们"), same, `${e.id}：同一天干开头写“你们”，其余不写`);
  }
});

test("合盘素材：换成“你”和“TA”后没有留下占位符，两个方向互相对调", () => {
  const meta = (a, b) => ({ a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 }, preview: true, now: { year: 2026, month: 11, day: 14 } });
  const bare = (s) => s.replace(/TA|你| /g, "");
  let seenAsym = 0;
  for (let i = 0; i < 60; i++) {
    const a = people[i], b = people[(i * 7 + 3) % people.length];
    if (a === b) continue;
    const d = pairDetail(a, b, ["lover", "friend", "family", "work"][i % 4], meta()), r = pairDetail(b, a, ["lover", "friend", "family", "work"][i % 4], meta());
    const text = [...d.sections.flatMap((s) => s.paras), ...d.scenes.flatMap((s) => s.paras)].join("\n");
    assert.doesNotMatch(text, /[{}]|TA [，。；：！？]|你你|TATA/, text.slice(0, 80));
    assert.ok(d.scenes.length >= 2, "至少前两个场景");
    assert.equal(d.sections[0].title, "你们各是什么样");
    const dm = a.table.find((t) => t.key === "day").gan, dt = b.table.find((t) => t.key === "day").gan;
    if (dm !== dt) {
      assert.equal(bare(d.sections[0].paras[0]), bare(r.sections[0].paras[0]), "两个方向的第一章是同一篇");
      assert.notEqual(d.sections[0].paras[0].slice(0, 2), r.sections[0].paras[0].slice(0, 2), "主语对调");
      seenAsym++;
    }
    const live = pairDetail(a, b, ["lover", "friend", "family", "work"][i % 4], { ...meta(), preview: false });
    assert.equal(live.sections[0].title, "你们各是什么样", "第一期素材已审定，不开预览也是新文字");
    assert.ok(live.scenes.length >= 2);
    assert.ok(pairChars(live) > 1000, `字数 ${pairChars(live)}`);
  }
  assert.ok(seenAsym > 20);
});

test("合盘素材：多照顾、多拿主意的场景里，{X} 是做得更多的那一方", () => {
  const meta = { a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 }, preview: true };
  const found = { iCare: 0, tCare: 0 };
  for (const a of people) for (const b of people) {
    const d = pairDetail(a, b, "lover", meta);
    if (d.type !== "care") continue;
    const rel = dayRelation(a.me, b.me);
    if (!["iCare", "tCare"].includes(rel)) continue;
    const first = d.scenes[0].paras[0];
    assert.match(first, rel === "iCare" ? /^你多照顾/ : /^TA 多照顾/, first);
    found[rel]++;
    if (found.iCare > 3 && found.tCare > 3) return;
  }
  assert.ok(found.iCare > 0 && found.tCare > 0);
});

const TEN = ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印"];
const ZHI12 = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const RELS4 = ["lover", "friend", "family", "work"];

test("第二期素材：日支、日支关系、分工、五行、大运、流年、后两个场景都有文字", () => {
  const ids = new Set(Object.values(LAYERS).flatMap((l) => l.entries.map((e) => e.id)));
  const need = [];
  for (const z of ZHI12) need.push(`pair.zhi.${z}`);
  for (const k of ["合", "冲", "半合", "刑", "害", "破", "同", "生", "管"]) for (const r of RELS4) need.push(`pair.zhirel.${k}.${r}`);
  for (const r of RELS4) for (const s of ["strong", "light", "both"]) need.push(`pair.lead.${r}.${s}`);
  for (const g of TEN) for (const r of RELS4) need.push(`pair.step.${g}.${r}`);
  for (const t of ["he2", "dong2", "mix", "oneHe", "oneDong"]) for (const r of RELS4) need.push(`pair.year.${t}.${r}`);
  for (const r of RELS4) for (const t of Object.keys(PAIR_TYPES)) for (const k of [3, 4]) need.push(`pair.scene.${r}.${t}.${k}`);
  assert.equal(need.length, 12 + 36 + 12 + 40 + 20 + 48);
  for (const id of need) assert.ok(ids.has(id), id);
});

test("第二期素材：每份合盘用上新的日支、分工、五行、大运、流年和四个场景，没有占位符，不重复同一句", () => {
  const meta = { a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 }, preview: true, now: { year: 2026, month: 11, day: 14 } };
  let years = 0;
  for (let i = 0; i < 80; i++) {
    const a = people[i % people.length], b = people[(i * 11 + 7) % people.length];
    if (a === b) continue;
    const rel = RELS4[i % 4];
    const d = pairDetail(a, b, rel, meta);
    const day = d.sections.find((s) => s.key === "day");
    const sameZhi = d.me.zhi === d.ta.zhi;
    assert.ok(day.paras.length >= (sameZhi ? 2 : 3), sameZhi ? "日支相同：合写一段，再加关系" : "日常相处：两个人各一段，再加日支关系一段");
    if (sameZhi) {
      assert.match(day.paras[0], new RegExp(`^你们的日支都是${d.me.zhi}`));
      assert.equal(day.paras.filter((p) => p.includes(`日支是${d.me.zhi}`)).length, 0, "日支相同不再各写一段");
    }
    assert.doesNotMatch(day.paras.join(""), /对你来说是.+容易|盲处|指生活/, "日常里不再用十神短语，也不用标签和定义句");
    const sha = d.sections.find((s) => s.key === "sha");
    assert.doesNotMatch(sha.paras.join(""), /这是你的|这是 TA 的|底气|帮一把|搭把手|搭一把手|小波折|不伤感情/);
    const spoken = [d.line, d.tip, ...(d.good || []), ...(d.rub || []), ...d.sections.flatMap((s) => s.paras || [])].join("\n");
    assert.doesNotMatch(spoken, /搭把手|搭一把手|推一把|拉一把|喘不过气|钻牛角尖|换换脑子|憋着|吵架/);
    for (const n of ["天乙贵人", "太极贵人", "文昌贵人", "禄神", "金舆", "国印", "福星贵人", "红艳", "桃花", "驿马", "华盖", "将星", "红鸾", "天喜", "学堂", "流霞", "劫煞", "亡神", "灾煞"]) {
      const hits = sha.paras.filter((p) => p.includes(n));
      assert.ok(hits.length <= 1, `${n} 两边都有时只写一段`);
      if (hits.length === 1 && hits[0].includes(`你的${n}`) && hits[0].includes(`TA 的${n}`)) {
        assert.match(hits[0], new RegExp(`你的${n}落在 TA `));
        assert.match(hits[0], new RegExp(`TA 的${n}落在你`));
      }
    }
    assert.equal(d.scenes.length, 4);
    assert.ok(d.luck.now.length >= 2 && d.luck.now.length <= 5, `大运和流年 ${d.luck.now.length} 段`);
    assert.ok(d.luck.facts.length >= 3, "原来的几句事实放在对照表里");
    const ys = d.luck.now.filter((s) => /^\d{4} 年（[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]年）：/.test(s));
    assert.ok(ys.length <= 3);
    years += ys.length;
    const text = [d.roles.care.text, d.roles.lead.text, ...d.wuxingNotes, ...d.luck.now, ...d.scenes.flatMap((s) => s.paras), ...d.sections.flatMap((s) => s.paras)].join("\n");
    assert.doesNotMatch(text, /[{}]|TA [，。；：！？]|你你|TATA|undefined/, text.slice(0, 60));
    const sentences = text.split(/[。\n]/).map((s) => s.trim()).filter((s) => s.length >= 8);
    const dup = sentences.filter((s, k) => sentences.indexOf(s) !== k);
    assert.deepEqual(dup, [], "同一份里没有重复的整句");
  }
  assert.ok(years > 80, "多数盘有关键年份");
});

test("第二期素材：没审定的取不到，合盘退回原来的文字；审定后和预览一样", () => {
  const meta = { a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 }, now: { year: 2026, month: 11, day: 14 } };
  const a = people[3], b = people[10];
  const live = pairDetail(a, b, "lover", meta), prev = pairDetail(a, b, "lover", { ...meta, preview: true });
  const reviewed = Object.values(LAYERS).filter((l) => /^pair/.test(Object.keys(LAYERS).find((k) => LAYERS[k] === l))).every((l) => l.entries.every((e) => e.ok));
  if (reviewed) assert.equal(pairChars(live), pairChars(prev));
  else assert.ok(pairChars(live) < pairChars(prev), "有没审定的：线上字数比预览少");
  const day = live.sections.find((s) => s.key === "day").paras.join("");
  if (!LAYERS.pairZhi.entries.every((e) => e.ok)) assert.match(day, /日常里，TA 的日支对你来说是/, "没审定就用原来的日常相处");
});

test("素材句式：同一组素材的结尾句开头不重复", () => {
  const groups = {
    日支: LAYERS.pairZhi.entries.filter((e) => e.id.startsWith("pair.zhi.")),
    日支关系: LAYERS.pairZhi.entries.filter((e) => e.id.startsWith("pair.zhirel.")),
    关键年份: LAYERS.pairLuck.entries.filter((e) => e.id.startsWith("pair.year.")),
  };
  for (const [name, list] of Object.entries(groups)) {
    const heads = {};
    for (const e of list) {
      const last = e.body.match(/[^。]+。/g).at(-1).replace(/\{[XYAB]\}/g, "X");
      const h = last.slice(0, 4);
      heads[h] = (heads[h] || 0) + 1;
    }
    for (const [h, n] of Object.entries(heads)) assert.ok(n <= (name === "日支" ? 2 : 6), `${name}的结尾“${h}”出现 ${n} 次`);
  }
});

const RESULT_PRAISE_OR_LOOKBACK = /会更|就会|才能|才会|反而|你会发现|会发现|更顺|更稳|更近|更省心|更周全|更完整|更长久|更牢|更有效|更有层次|更合理|更有默契|更好判断|更好配合|更好商量|比[^，。；]*更好|越来越|相处久了|久了会|回头看|回来看|回来读|过一段时间再看|留下了|这样的(相处|分工|小差别)|这份(主动|照顾|补位|体贴|帮忙|重视)|是很好的|很公平|很好的休息|状态很好|状态最好|会很投缘|会很舒服|会有收获|不错的结果|让[^，。；]{0,16}(更|有条理|保持|放心|安心|有温度|有回应|有落点|省心|不怕乱|被看见)/;
test("合盘文字逐句检查：不写结果、不评价、不回头看", async () => {
  const hits = Object.values(LAYERS).flatMap((l) => l.entries).filter((e) => e.id.startsWith("pair."))
    .flatMap((e) => e.body.split(/(?<=[。！？])/).filter((x) => RESULT_PRAISE_OR_LOOKBACK.test(x)).map((x) => `${e.id}：${x}`));
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(new URL("../paid/pair-full.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  for (const [, str] of code.matchAll(/"([^"\n]*[\u4e00-\u9fff][^"\n]*)"/g)) if (RESULT_PRAISE_OR_LOOKBACK.test(str)) hits.push(`pair-full.js：${str}`);
  assert.deepEqual(hits, []);
});

test("免费试读：每一句取到句号，不断在分号上", () => {
  let n = 0;
  for (let i = 0; i < 60; i++) {
    const a = people[i % people.length], b = people[(i * 7 + 3) % people.length];
    if (a === b) continue;
    const r = pairDetail(a, b, "lover", { a: { sex: "男", birthYear: 1990 }, b: { sex: "女", birthYear: 1995 }, now: { year: 2026, month: 11, day: 14 } });
    const p = pairPeek(r);
    assert.equal(p.lines.length, 3, `试读要够三句，不能只剩一句标签句：只有 ${p.lines.length} 句`);
    assert.doesNotMatch(p.lines[0], /[；，]$/, `第一句不能停在分号或逗号上：${p.lines[0]}`);
    assert.ok(p.lines.every((s) => s.length <= 60 && /[。！？]$/.test(s) && (s.match(/[一-鿿]/g) || []).length >= 10), JSON.stringify(p.lines));
    assert.ok(p.lines.every((s) => !/^(你|TA) ?是[甲乙丙丁戊己庚辛壬癸]/.test(s)), `日主像什么已经在免费页：${p.lines[0]}`);
    n++;
  }
  assert.ok(n > 40);
});

test("第三期：谁照顾谁按真实原因写，五行按喜用写，场景的 {X} 和谁照顾谁、谁拿主意同方向", () => {
  const { yongJi } = PAIR_ENGINE;
  let n = 0;
  for (let i = 0; i < people.length; i += 2) for (let j = 1; j < people.length; j += 7) for (const { value } of PAIR_RELATIONS) {
    if (i === j) continue;
    const d = pairDetail(people[i], people[j], value, { a: {}, b: {}, preview: true });
    const care = d.roles.care.text;
    assert.doesNotMatch(care, /可能|[{}]|undefined/, care);
    const first = care.split("。")[0];
    if (d.roles.care.who.startsWith("a") && !/日支/.test(first)) assert.match(care, /由你来做|由你来给|你的命盘根基|TA 的命盘喜|你照应 TA/, care);
    if (["b", "b?"].includes(d.roles.care.who) && !/日支/.test(first)) assert.match(care, /由 TA 来做|由 TA 来给|TA 的命盘根基|你的命盘喜|TA 照应你/, care);
    if (d.roles.care.who === "both") assert.match(care, /互相照应|没有固定的方向/, care);
    const mine = yongJi(people[i]);
    const wxTail = d.wuxingNotes.map((s) => s.split("。").slice(1).join("。").replace(/你|TA ?/g, "")).filter(Boolean);
    assert.equal(new Set(wxTail).size, wxTail.length, "五行两个方向的情形句不换主语重复");
    for (const s of d.wuxingNotes) {
      assert.doesNotMatch(s, /[{}]|少，TA 的|补上/, s);
      const m = s.match(/^你的命盘(不)?喜(.)/);
      if (m && mine) assert.equal(mine.yong.includes(m[2]), !m[1], `说你喜的一定在喜用里，说不喜的一定不在：${s}`);
    }
    const look = d.sections.find((x) => x.key === "look").paras;
    assert.ok(look.length <= 2, look.join("\n"));
    const point = look[1] || "";
    assert.doesNotMatch(point, /[{}]|可能/, point);
    const m = point.match(/^(你|TA) ?的.(生|管着)/);
    if (m) {
      const who = m[2] === "生" ? d.roles.care.who : d.roles.lead.who;
      assert.equal(m[1] === "你", who === "a" || who === "a?", `“最主要的一处”的生、管方向和谁照顾谁、谁拿主意一致：${point}`);
    }
    const more = (who) => (who === "b" || who === "b?" ? "TA" : "你");
    for (const sc of d.scenes) {
      const t = sc.paras.join("");
      if (d.type === "care" && /多照顾/.test(t)) assert.ok(t.startsWith(more(d.roles.care.who)) || t.includes(`${more(d.roles.care.who)}多照顾`), t);
    }
    n++;
  }
  assert.ok(n > 100);
});

test("搭配的一句话发给对方看也读得通：不写“你”“TA”", () => {
  for (const [type, t] of Object.entries(PAIR_TYPES)) assert.ok(!/你|TA/.test(t.line), `${type}：${t.line}`);
});

test("日主关系从“你”这边看 TA：TA 生你是 tCare，你管 TA 是 iPush", async () => {
  const { dayRelation } = await import("../engine/pair.js");
  assert.equal(dayRelation("木", "木"), "same");
  assert.equal(dayRelation("木", "水"), "tCare");
  assert.equal(dayRelation("木", "火"), "iCare");
  assert.equal(dayRelation("木", "金"), "tPush");
  assert.equal(dayRelation("木", "土"), "iPush");
});

test("还原命盘时十神重新算，不用浏览器发来的", async () => {
  const { resultOfChart } = await import("../engine/pair.js");
  const forged = { gan: "甲", zhi: "子", shishen: "正官" };
  const r = resultOfChart({ pillars: { year: forged, month: forged, day: { gan: "甲", zhi: "午", shishen: "正官" }, hour: null }, dayun: [], currentGz: "丙午", currentYear: 2026, sex: "男" });
  assert.equal(r.pillars.year.shishen, "比肩");
  assert.equal(r.pillars.hour, null);
});

test("五种关系的名字不用“克”", async () => {
  const { relations, ELEMENTS } = await import("../engine/report.js");
  for (const el of ELEMENTS) for (const r of relations(el)) assert.ok(!r.label.includes("克"), r.label);
});

test("五行方位各写各的，浅暖色只给土不给金", async () => {
  const { lucky, ELEMENTS } = await import("../engine/report.js");
  const l = lucky(ELEMENTS);
  assert.deepEqual(l.directions.map((d) => d.dir), ["东", "南", "本地", "西", "北"]);
  const metal = l.colors.find((c) => c.element === "金").list.map((c) => c.name);
  assert.ok(!metal.some((n) => /黄|米|棕/.test(n)), metal.join("、"));
  assert.ok(l.colors.find((c) => c.element === "土").list.some((c) => c.name === "黄"));
});

test("遇到难事的选项按年龄段给：不满 18 岁不谈换工作、感情，60 岁以上不谈求职", async () => {
  const { SCENE_KEYS, ageBand } = await import("../engine/themes.js");
  assert.ok(!SCENE_KEYS.kid.includes("job") && !SCENE_KEYS.kid.includes("love"));
  assert.ok(!SCENE_KEYS.old.includes("job"));
  assert.deepEqual([ageBand(2010, 2027), ageBand(2009, 2027), ageBand(1967, 2027), ageBand(1968, 2027)], ["kid", "adult", "old", "adult"]);
});

test("会员内容只由会员项目打开，不单独卖", async () => {
  const { CATALOG, LEGACY, OPEN_BY } = await import("../engine/catalog.js");
  assert.equal(CATALOG.today, undefined);
  for (const content of ["today", "month"]) for (const sku of OPEN_BY[content]) assert.ok((CATALOG[sku] || LEGACY[sku]).days, `${content} 被 ${sku} 打开`);
});
