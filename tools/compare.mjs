// 拿 compare_dump.py 用原脚本算出的答案，逐条和网页版 bazi-core.js 对比。
// 用法：node tools/compare.mjs 答案文件.json

import { readFileSync } from "node:fs";
import { computeCore, lunarToSolar } from "../engine/bazi-core.js";

const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
const now = { year: data.now };

function norm(r) {
  const pillar = (p) => (p ? { gan: p.gan, zhi: p.zhi, shishen: p.shishen, canggan: p.canggan.join("、") } : null);
  return {
    lunarText: r.lunarText,
    zishi: r.zishi,
    pillars: {
      year: pillar(r.pillars.year), month: pillar(r.pillars.month),
      day: pillar(r.pillars.day), hour: pillar(r.pillars.hour),
    },
    forward: r.forward,
    qiyun: [r.qiyun.years, r.qiyun.months],
    dayun: r.dayun.map((row) => [row.step, row.ages, row.gz + (row.xiaoyun ? "（小运）" : "")]),
    currentGz: r.currentGz,
    warnings: r.warnings,
    yearNum: r.yearNum,
    jieName: r.jieName,
  };
}

const failures = [];
const byKind = {};

for (const c of data.cases) {
  const [year, month, day] = c.date;
  byKind[c.kind] = byKind[c.kind] || { total: 0, ok: 0 };
  byKind[c.kind].total++;
  let got;
  try {
    got = norm(computeCore({
      date: { year, month, day }, hour: c.hour, minute: c.minute,
      shichen: c.shichen, sex: c.sex, place: c.place, now,
    }));
  } catch (e) {
    got = { error: e.message };
  }
  const want = c.expect || { error: c.error };
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  if (a === b) byKind[c.kind].ok++;
  else failures.push({ case: c, got, want });
}

let lunarOk = 0;
const lunarFail = [];
for (const l of data.lunar) {
  let got;
  try {
    const s = lunarToSolar(l.y, l.m, l.d, l.leap);
    got = [s.year, s.month, s.day];
  } catch {
    got = "error";
  }
  const want = l.solar || "error";
  if (JSON.stringify(got) === JSON.stringify(want)) lunarOk++;
  else lunarFail.push({ l, got, want });
}

for (const [k, v] of Object.entries(byKind)) console.log(`${k}: ${v.ok}/${v.total} 一致`);
console.log(`lunar-to-solar: ${lunarOk}/${data.lunar.length} 一致`);

if (failures.length || lunarFail.length) {
  console.log(`\n不一致 ${failures.length + lunarFail.length} 条，前 5 条：`);
  for (const f of failures.slice(0, 5)) {
    console.log(JSON.stringify(f.case.date), f.case.hour, f.case.minute, f.case.shichen, f.case.sex);
    for (const key of Object.keys(f.want)) {
      if (JSON.stringify(f.got[key]) !== JSON.stringify(f.want[key])) {
        console.log(`  ${key}: 网页版 ${JSON.stringify(f.got[key])}  原脚本 ${JSON.stringify(f.want[key])}`);
      }
    }
  }
  for (const f of lunarFail.slice(0, 5)) console.log("农历", JSON.stringify(f));
  process.exit(1);
}
console.log("\n全部一致 ✅");
