import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = join(root, "..", "assets");
for (const f of ["zhanghao.js", "zhanghao.css"]) {
  if (!existsSync(join(src, f))) { console.log(`找不到主站的 ${f}，沿用 vendor/ 里现有的那份`); continue; }
  copyFileSync(join(src, f), join(root, "vendor", f));
}
console.log("账号组件已同步到 vendor/");
