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

const MAIN_SITE_RADIUS = /^(0|50%|inherit|var\(--r-(xs|full)\))$/;
const offListRadii = (cssWithComments) => [...cssWithComments.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?<![-\w])border-radius:\s*([^;}]+?)\s*(?:!important)?\s*(?:;|\})/g)]
  .map((m) => m[1]).filter((v) => !v.split(/\s+/).every((p) => MAIN_SITE_RADIUS.test(p)));
const MAIN_SITE_ONLY_ASSET_STYLES = ["lianxi.css", "hezuo.css", "liuzhuan.css", "moyi.css"];

const roundBad = [];
for (const name of Object.keys(PAGES).map((p) => p.replace(".html", ""))) {
  const dir = join(root, "src", name, "styles");
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".css"))) {
    for (const v of offListRadii(readFileSync(join(dir, f), "utf8"))) roundBad.push(`${name}/${f}：border-radius: ${v}`);
  }
}
for (const f of MAIN_SITE_ONLY_ASSET_STYLES) {
  for (const v of offListRadii(readFileSync(join(root, "assets", f), "utf8"))) roundBad.push(`assets/${f}：border-radius: ${v}`);
}
if (roundBad.length) console.log("  清单以外的圆角：\n  " + roundBad.join("\n  "));
ok("主站圆角只用 --r-xs、--r-full 和 50%", roundBad.length === 0);
process.exit(failed ? 1 : 0);
