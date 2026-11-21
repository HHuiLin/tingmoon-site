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

// 2026-11-20：主站是纸面，用方角。圆角只用 assets/sheji.css 的 --r-xs（2px），胶囊用 --r-full，圆形写 50%。
// 八字站是能点的控件，用 --r-sm、--r-md（见 bazi/tools/test-ui-build.mjs）。两边只从同一份变量取值，不在页面文件里写像素。
const roundBad = [];
for (const name of Object.keys(PAGES).map((p) => p.replace(".html", ""))) {
  const dir = join(root, "src", name, "styles");
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".css"))) {
    const css = readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/(?<![-\w])border-radius:\s*([^;}]+?)\s*(?:!important)?\s*(?:;|\})/g)) {
      if (!m[1].split(/\s+/).every((p) => /^(0|50%|inherit|var\(--r-(xs|full)\))$/.test(p))) roundBad.push(`${name}/${f}：border-radius: ${m[1]}`);
    }
  }
}
// 只在主站加载的公用样式也算主站（zhanghao.css 两个站都用，跟账号组件一起另行处理）
for (const f of ["lianxi.css", "hezuo.css", "liuzhuan.css", "moyi.css"]) {
  const css = readFileSync(join(root, "assets", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of css.matchAll(/(?<![-\w])border-radius:\s*([^;}]+?)\s*(?:!important)?\s*(?:;|\})/g)) {
    if (!m[1].split(/\s+/).every((p) => /^(0|50%|inherit|var\(--r-(xs|full)\))$/.test(p))) roundBad.push(`assets/${f}：border-radius: ${m[1]}`);
  }
}
if (roundBad.length) console.log("  清单以外的圆角：\n  " + roundBad.join("\n  "));
ok("主站圆角只用 --r-xs、--r-full 和 50%", roundBad.length === 0);
process.exit(failed ? 1 : 0);
