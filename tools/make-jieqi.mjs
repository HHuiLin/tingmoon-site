// 生成 assets/jieqi-data.js：二十四节气的日期，和一个“今日干支”的起点。
// 为什么：以前首页、颐养、日历脚本各抄了一份“寿星公式”，自己算；公式在个别年份会差一天（2026 年雨水就算成了 2/19，实际是 2/18）。
// 现在全站只用一个来源：八字站的精确引擎（bazi-report/engine，tyme4ts，精确到秒），由这个脚本把结果算好、写成数据，页面只读不算。
// 什么时候跑：快到 2100 年需要往后续，或者八字站引擎升级以后：node tools/make-jieqi.mjs
// 需要八字站文件夹（bazi-report）和主站文件夹（tingmoon-site）放在同一个上级目录里。

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const engine = pathToFileURL(join(root, "..", "bazi-report", "engine", "bazi-core.js")).href;
const { solarTermUs, usToBeijing, dayGz, GAN, ZHI } = await import(engine);

// 从小寒数起的 24 个节气的太阳黄经（页面里节气序号也是这个顺序：0 小寒、1 大寒、2 立春……23 冬至）
const LON = [285, 300, 315, 330, 345, 0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
const FROM = 2023, TO = 2100; // 从 2023 年起：2024 年 1 月初还没到小寒时，要用去年冬至

const pad = (n) => String(n).padStart(2, "0");
const ri = {};
for (let y = FROM; y <= TO; y++) {
  ri[y] = LON.map((lon) => { const t = usToBeijing(solarTermUs(y, lon)); return pad(t.month) + pad(t.day); });
}

// 今日干支的起点：2024-01-01 是 60 甲子里的第几个；之后每过一天加 1
const gz0 = dayGz(2024, 1, 1);
const gzIndex = [...Array(60).keys()].find((i) => GAN[i % 10] + ZHI[i % 12] === gz0);
const data = { from: FROM, to: TO, gz0: { date: "2024-01-01", i: gzIndex }, ri };

const text = `/* 节气日期和今日干支的数据。自动生成，不要手改：node tools/make-jieqi.mjs
   来源：八字站的精确引擎（tyme4ts）。读取用 assets/jieqi.js。
   ri：年 → 24 个节气的“月日”（从小寒数起，北京时间的日期）；gz0：2024-01-01 的干支序号，之后每天加 1 */
window.JIEQI_DATA = ${JSON.stringify(data)};
`;
writeFileSync(join(root, "assets", "jieqi-data.js"), text);
console.log(`assets/jieqi-data.js：${FROM}–${TO} 年，${text.length} 字节；2024-01-01 是 ${gz0}（第 ${gzIndex} 个）`);
