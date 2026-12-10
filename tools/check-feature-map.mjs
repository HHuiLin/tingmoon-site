import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const MAP = "功能地图.md";
const readAll = (dir, exts, deep = false) => !existsSync(join(root, dir)) ? "" : readdirSync(join(root, dir)).map((f) => {
  const path = join(root, dir, f);
  if (statSync(path).isDirectory()) return deep ? readAll(join(dir, f), exts, deep) : "";
  return exts.some((e) => f.endsWith(e)) ? readFileSync(path, "utf8") : "";
}).join("\n");
const SOURCES = {
  "主站": [readAll(".", [".html"]), readAll("assets", [".js", ".json"]), readAll("src", [".js", ".html"], true)].join("\n"),
  "新主站": readAll("web", [".svelte", ".js"], true),
  "八字站": [readAll("bazi/src/ui", [".js"]), readAll("bazi/engine", [".js"]), readAll("bazi", [".html"])].join("\n"),
};

const lines = readFileSync(join(root, MAP), "utf8").split("\n");
let site = null;
const bad = [];
let rows = 0;
lines.forEach((line, i) => {
  const head = line.match(/^## (主站|新主站|八字站)/);
  if (head) { site = head[1]; return; }
  if (/^## /.test(line)) { site = null; return; }
  if (!site || !line.startsWith("| ") || /^\| (功能|---)/.test(line)) return;
  const cells = line.split("|").slice(1, -1).map((c) => c.trim());
  const shown = [...(cells.at(-1) || "").matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  rows++;
  if (!shown.length) bad.push(`${MAP}:${i + 1}  “${cells[0]}”最后一列没写打开后能看到的字`);
  for (const text of shown) {
    if (!SOURCES[site].includes(text)) bad.push(`${MAP}:${i + 1}  “${cells[0]}”：${site}源码里找不到“${text}”`);
  }
});

if (!rows) bad.push(`${MAP} 里没读到功能表`);
if (bad.length) {
  console.log(bad.join("\n"));
  console.log("改法：按钮名、标题改了，就把功能地图里这一行改成页面上现在的字；功能删了，就删这一行。");
  process.exit(1);
}
console.log(`功能地图 ${rows} 项，页面上的字都还在`);
