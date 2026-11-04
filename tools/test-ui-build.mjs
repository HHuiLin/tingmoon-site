// 检查 try.html 是不是由 src/ 里的小文件拼出来的最新版：node tools/test-ui-build.mjs
// 失败说明有人直接改了 try.html 里拼进去的那一段，或者改了 src/ 却忘了运行 node tools/build-ui.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi } from "./build-ui.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };

for (const [dir, ext, what] of [["src/styles", ".css", "样式"], ["src/ui", ".js", "界面脚本"]]) {
  const files = readdirSync(join(root, dir)).filter((f) => f.endsWith(ext)).sort();
  ok(`${what}拆成了多个文件，文件名前面有序号`, files.length >= 2 && files.every((f) => /^\d\d-/.test(f)));
  ok(`每个${what}文件都不是空的，且以换行结尾`, files.every((f) => { const t = readFileSync(join(root, dir, f), "utf8"); return t.trim() !== "" && t.endsWith("\n"); }));
}
ok("try.html 是最新的（src/ 拼出来和它一样）", !buildUi({ check: true }).changed);
process.exit(failed ? 1 : 0);
