// 检查页面是不是由 src/ 里的小文件拼出来的最新版：node tools/test-ui-build.mjs
// 失败说明有人直接改了页面里拼进去的那一段，或者改了 src/ 却忘了运行 node tools/build-ui.mjs
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi, PAGES } from "./build-ui.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };

for (const [page, parts] of Object.entries(PAGES)) {
  const name = page.replace(".html", "");
  for (const part of parts) {
    const dir = join(root, "src", name, part.dir);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(part.ext)).sort() : [];
    const what = `${page} 的${part.ext === ".css" ? "样式" : "脚本"}`;
    ok(`${what}：拆成了多个文件，文件名前面有序号`, files.length >= 2 && files.every((f) => /^\d\d-/.test(f)));
    ok(`${what}：每个文件都不是空的，且以换行结尾`, files.every((f) => { const t = readFileSync(join(dir, f), "utf8"); return t.trim() !== "" && t.endsWith("\n"); }));
  }
}
const { changed } = buildUi({ check: true });
ok(`页面都是 src/ 拼出来的最新版${changed.length ? "（不是最新的：" + changed.join("、") + "）" : ""}`, changed.length === 0);
process.exit(failed ? 1 : 0);
