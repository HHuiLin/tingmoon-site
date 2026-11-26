import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = "https://geo.datav.aliyun.com/areas_v3/bound/";
const round = (n) => Math.round(n * 100) / 100;
const NO_CHILDREN = [403, 404];
const PROVINCES_WITHOUT_CITIES = [110000, 120000, 310000, 500000, 810000, 820000];

async function childrenOf(code, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${BASE}${code}_full.json`);
      if (NO_CHILDREN.includes(r.status)) return null;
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

console.log("从阿里云 DataV.GeoAtlas 拉全国区划，约 400 个请求，需要联网…");
const provinces = await childrenOf(100000);
const result = await pool(provinces, 6, async (p) => {
  const kids = (await childrenOf(p.code)) || [];
  if (PROVINCES_WITHOUT_CITIES.includes(p.code) && kids.length) return { name: p.name, cities: [{ name: p.name, lon: p.lon, d: kids.map((k) => [k.name, k.lon]) }] };
  const cities = await pool(kids, 4, async (c) => {
    const ds = c.n > 0 ? (await childrenOf(c.code)) || [] : [];
    return { name: c.name, lon: c.lon, d: ds.map((k) => [k.name, k.lon]) };
  });
  return { name: p.name, cities };
});

const lines = result.map((p) => "  " + JSON.stringify(p)).join(",\n");
writeFileSync(fileURLToPath(new URL("../engine/regions.js", import.meta.url)), `export const REGIONS = [\n${lines},\n];\n`);
const nCity = result.reduce((a, p) => a + p.cities.length, 0);
const nDist = result.reduce((a, p) => a + p.cities.reduce((b, c) => b + c.d.length, 0), 0);
console.log(`省 ${result.length}，市 ${nCity}，区县 ${nDist}`);
