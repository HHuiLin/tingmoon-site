// 全站账号组件的源文件在主站 ../tingmoon-site/assets/zhanghao.{js,css}，八字站要用同一份。
// 这里把它复制到 vendor/（build-site 会连 vendor/ 一起发布）。改了组件后跑一次：node tools/sync-zhanghao.mjs
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = join(root, "..", "tingmoon-site", "assets");
for (const f of ["zhanghao.js", "zhanghao.css"]) {
  if (!existsSync(join(src, f))) { console.log(`找不到主站的 ${f}，沿用 vendor/ 里现有的那份`); continue; }
  copyFileSync(join(src, f), join(root, "vendor", f));
}
console.log("账号组件已同步到 vendor/");
