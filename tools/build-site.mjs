import { rmSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi } from "./build-ui.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

buildUi();

const FILES = [
  "index.html", "shufang.html", "yiyang.html", "legal.html", "404.html",
  "_headers", "robots.txt", "sitemap.xml", "jieqi.ics",
  "favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-512.png",
];
const LOCAL_ONLY_ASSETS = new Set(["assets/moyun.jpg", "assets/yue/shuimo.jpg"]);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of FILES) copyFileSync(join(root, f), join(dist, f));

function copyAssets(dir) {
  const rel = relative(root, dir).replace(/\\/g, "/");
  mkdirSync(join(dist, rel), { recursive: true });
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const key = relative(root, full).replace(/\\/g, "/");
    if (LOCAL_ONLY_ASSETS.has(key)) continue;
    if (entry.isDirectory()) copyAssets(full);
    else copyFileSync(full, join(dist, key));
  }
}
copyAssets(join(root, "assets"));

console.log("已生成主站 dist/");
