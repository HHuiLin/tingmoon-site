// 检查网页版新加的部分：夏令时、均时差、真太阳时、对四柱的影响。
// 用法：node tools/check-solar.mjs

import { paiPan } from "../engine/bazi.js";
import { equationOfTime, removeChinaDst } from "../engine/solar-time.js";
import { findCity } from "../engine/cities.js";

let fail = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? "  " + detail : ""}`);
  if (!ok) fail++;
}
const gz = (p) => (p ? p.gan + p.zhi : "未知");
const four = (r) => ["year", "month", "day", "hour"].map((k) => gz(r.pillars[k])).join(" ");
const now = { year: 2026 };

// 均时差：天文年历公认值，2 月中旬约 −14 分钟，11 月初约 +16 分钟，4 月中、6 月中、9 月初接近 0
const eot = [
  [[2026, 2, 11], -14.2], [[2026, 5, 14], 3.7], [[2026, 7, 26], -6.5],
  [[2026, 11, 3], 16.4], [[2026, 4, 15], 0], [[2026, 6, 13], 0],
];
for (const [[y, m, d], want] of eot) {
  const got = equationOfTime(y, m, d);
  check(`均时差 ${y}-${m}-${d}`, Math.abs(got - want) < 0.8, `算出 ${got.toFixed(1)} 分，参考 ${want}`);
}

// 夏令时
const dst = removeChinaDst({ year: 1988, month: 7, day: 1, hour: 10, minute: 0 });
check("1988-07-01 10:00 在夏令时内，减 1 小时", dst.dst && dst.clock.hour === 9);
check("1985-07-01 不在夏令时", !removeChinaDst({ year: 1985, month: 7, day: 1, hour: 10, minute: 0 }).dst);
check("1991-09-15 00:30 仍在夏令时", removeChinaDst({ year: 1991, month: 9, day: 15, hour: 0, minute: 30 }).dst);
check("1991-09-15 03:00 已结束", !removeChinaDst({ year: 1991, month: 9, day: 15, hour: 3, minute: 0 }).dst);

// 样张：杭州 17:30 → 校正后约 17:29，仍是酉时，四柱不变
const sample = paiPan({
  calendar: "solar", year: 1996, month: 7, day: 20, time: { hour: 17, minute: 30 },
  sex: "女", city: findCity("杭州"), now,
});
check("样张四柱不变", four(sample) === "丙子 乙未 戊午 辛酉", four(sample));
check("样张校正后约 17:2x", sample.correction.localText.startsWith("1996-07-20 17:2"), sample.correction.localText);
check("样张大运逆排、甲午起", !sample.forward && sample.dayun[1].gz === "甲午");

// 乌鲁木齐 18:00（1995 年没有夏令时）：经度差 −2 时 10 分，当地太阳时约 15:5x，是申时
const wlmq = paiPan({
  calendar: "solar", year: 1995, month: 5, day: 15, time: { hour: 18, minute: 0 },
  sex: "男", city: findCity("乌鲁木齐"), now,
});
const wlmqRaw = paiPan({
  calendar: "solar", year: 1995, month: 5, day: 15, time: { hour: 18, minute: 0 }, sex: "男", now,
});
check("乌鲁木齐 18:00 → 申时", wlmq.correction.localText.startsWith("1995-05-15 15:5") && wlmq.pillars.hour.zhi === "申",
  `${wlmq.correction.localText} ${four(wlmq)}`);
check("乌鲁木齐 年月日柱不受影响", four(wlmq).slice(0, 8) === four(wlmqRaw).slice(0, 8), four(wlmqRaw));

// 乌鲁木齐 01:00：当地太阳时退回前一天 22:5x，日柱应变成前一天
const wlmq2 = paiPan({
  calendar: "solar", year: 1995, month: 5, day: 16, time: { hour: 1, minute: 0 },
  sex: "男", city: findCity("乌鲁木齐"), now,
});
check("乌鲁木齐 5-16 01:00 → 前一天亥时，日柱同 5-15", wlmq2.correction.localText.startsWith("1995-05-15 22:")
  && gz(wlmq2.pillars.day) === gz(wlmq.pillars.day) && wlmq2.pillars.hour.zhi === "亥",
  `${wlmq2.correction.localText} ${four(wlmq2)}`);

// 新疆 + 夏令时：1990-05-15 18:00 先减 1 小时，再减 2 小时多，是未时
const wlmq3 = paiPan({
  calendar: "solar", year: 1990, month: 5, day: 15, time: { hour: 18, minute: 0 },
  sex: "男", city: findCity("乌鲁木齐"), now,
});
check("乌鲁木齐 1990 夏令时 18:00 → 未时", wlmq3.pillars.hour.zhi === "未", `${wlmq3.correction.localText} ${four(wlmq3)}`);

// 夏令时 + 真太阳时一起：1988-07-01 北京 13:10 → 标准 12:10 → 午时（不减就是未时）
const bj = paiPan({
  calendar: "solar", year: 1988, month: 7, day: 1, time: { hour: 13, minute: 10 },
  sex: "女", city: findCity("北京"), now,
});
check("1988 夏令时 北京 13:10 → 午时", bj.pillars.hour.zhi === "午", `${bj.correction.localText} ${four(bj)}`);
check("夏令时有中文说明", bj.notes.some((n) => n.includes("夏令时")));

// 不填出生地：和原脚本口径完全一致（只减夏令时）
const noCity = paiPan({
  calendar: "solar", year: 1996, month: 7, day: 20, time: { hour: 17, minute: 30 }, sex: "女", now,
});
check("不填出生地也能排", four(noCity) === "丙子 乙未 戊午 辛酉" && noCity.correction === null);

// 农历输入
const lunar = paiPan({
  calendar: "lunar", year: 1990, month: 4, day: 21, time: { shichen: "午" }, sex: "男", now,
});
check("农历 1990 四月廿一 = 1990-05-15", lunar.solarDate.month === 5 && lunar.solarDate.day === 15, four(lunar));

console.log(fail ? `\n${fail} 项没通过` : "\n全部通过 ✅");
process.exit(fail ? 1 : 0);
