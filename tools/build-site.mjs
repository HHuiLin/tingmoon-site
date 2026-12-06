import { rmSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi } from "./build-ui.mjs";
import { fingerprint, danglingRefs } from "./zhiwen.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

buildUi();

const FILES = [
  "index.html", "shufang.html", "yiyang.html", "legal.html", "404.html",
  "_headers", "robots.txt", "sitemap.xml", "jieqi.ics",
  "favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-512.png",
];
const LOCAL_ONLY_ASSETS = new Set(["assets/moyun.jpg", "assets/yue/shuimo.jpg", "assets/tanhuang.js"]);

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

const UNHASHED = new Set(["assets/hezuo.json"]);
fingerprint(dist, {
  hash: (f) => /^assets\/(vendor\/)?[^/]+\.(js|json)$/.test(f) && !UNHASHED.has(f),
  rewriteIn: (f) => f.endsWith(".html"),
});
const dangling = danglingRefs(dist, { pattern: /["'(=](\/?assets\/[^"'`)\s>]+\.(?:json|js|css))(?=["'`)\s>?])/g, inFiles: (f) => f.endsWith(".html") });
if (dangling.length) { console.error("页面里引用了 dist/ 里没有的文件：\n  " + dangling.join("\n  ")); process.exit(1); }

console.log("已生成主站 dist/");
