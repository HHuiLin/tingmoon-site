// 生成要放到 Cloudflare Pages 上的主站文件夹 dist/：只放页面、响应头、图标、节气日历和线上会用到的 assets/，
// 跳过源码 src/、工具 tools/、八字站 bazi/、说明文档，以及仅本机出图用的素材（assets/moyun.jpg、assets/yue/shuimo.jpg）。
// 用法：node tools/build-site.mjs，再 wrangler pages deploy dist --project-name tingmoon-site --branch main

import { rmSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi } from "./build-ui.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

// 发布前先确保页面是 src/ 拼出来的最新版
buildUi();

const FILES = [
  "index.html", "shufang.html", "yiyang.html", "legal.html", "404.html",
  "_headers", "robots.txt", "sitemap.xml", "jieqi.ics",
  "favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-512.png",
];
// 只给本机出图工具（tools/share-card.html、tools/make-shuimo.py）用的底图，不上传到线上
const SKIP_ASSETS = new Set(["assets/moyun.jpg", "assets/yue/shuimo.jpg"]);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of FILES) copyFileSync(join(root, f), join(dist, f));

function copyAssets(dir) {
  const rel = relative(root, dir).replace(/\\/g, "/");
  mkdirSync(join(dist, rel), { recursive: true });
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const key = relative(root, full).replace(/\\/g, "/");
    if (SKIP_ASSETS.has(key)) continue;
    if (entry.isDirectory()) copyAssets(full);
    else copyFileSync(full, join(dist, key));
  }
}
copyAssets(join(root, "assets"));

console.log("已生成主站 dist/");
