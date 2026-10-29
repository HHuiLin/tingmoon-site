// 双人匹配度测试：node --test tools/test-pair.mjs
// 拿一批真实生日两两比，确认每种搭配都出得来、每份结果都有话可说、文字里没有分数和好坏判断。

import { test } from "node:test";
import assert from "node:assert/strict";
import { paiPan } from "../engine/bazi.js";
import { buildReport } from "../engine/report.js";
import { pairMatch, PAIR_TYPES, PAIR_RELATIONS } from "../engine/pair.js";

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
