import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const engine = pathToFileURL(join(root, "bazi", "engine", "bazi-core.js")).href;
const { solarTermUs, usToBeijing, dayGz, GAN, ZHI } = await import(engine);

const TERM_LONGITUDES_FROM_XIAOHAN = [285, 300, 315, 330, 345, 0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
const FIRST_YEAR_SHOWN = 2024;
const FROM = FIRST_YEAR_SHOWN - 1, TO = 2100;

const pad = (n) => String(n).padStart(2, "0");
const ri = {};
for (let y = FROM; y <= TO; y++) {
  ri[y] = TERM_LONGITUDES_FROM_XIAOHAN.map((lon) => { const t = usToBeijing(solarTermUs(y, lon)); return pad(t.month) + pad(t.day); });
}

const gz0 = dayGz(2024, 1, 1);
const gzIndex = [...Array(60).keys()].find((i) => GAN[i % 10] + ZHI[i % 12] === gz0);
const data = { from: FROM, to: TO, gz0: { date: "2024-01-01", i: gzIndex }, ri };

const text = `window.JIEQI_DATA = ${JSON.stringify(data)};
`;
writeFileSync(join(root, "assets", "jieqi-data.js"), text);
console.log(`assets/jieqi-data.js：${FROM}–${TO} 年，${text.length} 字节；2024-01-01 是 ${gz0}（第 ${gzIndex} 个）`);
