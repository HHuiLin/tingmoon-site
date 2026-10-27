// 生成 engine/regions.js：全国 省 → 市 → 区县 的行政中心经度。
// 数据来源：阿里云 DataV.GeoAtlas 行政区划边界数据（每个区划自带 center 坐标，WGS84/GCJ02 差异对经度影响 < 0.01°，可忽略）。
// 用法：node tools/build-regions.mjs   （需要联网，约 400 个请求，跑一次就够）

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = "https://geo.datav.aliyun.com/areas_v3/bound/";
const round = (n) => Math.round(n * 100) / 100;

async function get(code, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${BASE}${code}_full.json`);
      if (r.status === 404 || r.status === 403) return null; // 没有下一级
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).features.filter((f) => f.properties.center).map((f) => ({
        code: f.properties.adcode, name: f.properties.name, lon: round(f.properties.center[0]),
        n: f.properties.childrenNum,
      }));
    } catch (e) {
      if (i === tries - 1) throw new Error(`${code}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

const provinces = await get(100000);
const result = await pool(provinces, 6, async (p) => {
  const kids = (await get(p.code)) || [];
  // 直辖市 / 港澳：下一级直接是区，把“市”设成和省同名
  if ([110000, 120000, 310000, 500000, 810000, 820000].includes(p.code) && kids.length) return { name: p.name, cities: [{ name: p.name, lon: p.lon, d: kids.map((k) => [k.name, k.lon]) }] };
  const cities = await pool(kids, 4, async (c) => {
    const ds = c.n > 0 ? (await get(c.code)) || [] : [];
    return { name: c.name, lon: c.lon, d: ds.map((k) => [k.name, k.lon]) };
  });
  return { name: p.name, cities };
});

const lines = result.map((p) => "  " + JSON.stringify(p)).join(",\n");
const header = `// 全国 省 → 市 → 区县 的行政中心经度（东经，度，精确到 0.01°，约 2.4 秒）。\n// 由 tools/build-regions.mjs 生成，不要手改。数据来源：阿里云 DataV.GeoAtlas 行政区划数据。\n`;
writeFileSync(fileURLToPath(new URL("../engine/regions.js", import.meta.url)), `${header}export const REGIONS = [\n${lines},\n];\n`);
const nCity = result.reduce((a, p) => a + p.cities.length, 0);
const nDist = result.reduce((a, p) => a + p.cities.reduce((b, c) => b + c.d.length, 0), 0);
console.log(`省 ${result.length}，市 ${nCity}，区县 ${nDist}`);
