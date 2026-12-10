import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi, PAGES, SHARED_CSS_PAGES } from "./build-ui.mjs";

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

const linked = Object.keys(SHARED_CSS_PAGES).filter((p) => /<link[^>]+rel="stylesheet"/.test(readFileSync(join(root, p), "utf8")));
ok(`页头不外链样式表，公用样式拼进页面${linked.length ? "（还在外链：" + linked.join("、") + "）" : ""}`, linked.length === 0);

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
const MOTION_STYLE_FILES = [
  ...Object.keys(PAGES).flatMap((p) => { const d = join(root, "src", p.replace(".html", ""), "styles"); return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".css")).map((f) => join(d, f)) : []; }),
  ...["liuzhuan.css", "moyi.css", "lianxi.css", "hezuo.css", "zhanghao.css", "gundong.css"].map((f) => join(root, "assets", f)),
];
const looseMotion = [], looseHover = [];
for (const file of MOTION_STYLE_FILES) {
  const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const name = file.slice(root.length);
  for (const d of css.matchAll(/(?<![-\w])(transition|animation)(-duration|-timing-function)?:\s*([^;{}]+?)\s*(?:!important)?\s*(?=[;}])/g)) {
    for (const item of d[3].split(/,(?![^(]*\))/)) {
      if (/\binfinite\b/.test(item) || item.trim() === "none") continue;
      const bare = item.replace(/var\(--[\w-]+(?:,\s*var\(--[\w-]+\))*\)\)?/g, "").replace(/calc\([^)]*\)/g, "");
      const firstTime = bare.match(/(?<![\w.-])\d*\.?\d+m?s\b/);
      const rawDuration = firstTime && !/^(0s|\.01s)$/.test(firstTime[0]) && !/var\(--(dur|spring)-/.test(item.slice(0, item.indexOf(firstTime[0])));
      if (rawDuration || /cubic-bezier|\bease(-in|-out|-in-out)?\b/.test(bare)) looseMotion.push(`${name}: ${d[0].trim()}`);
    }
  }
  const outsideHoverMedia = css.replace(/@media\s*\(hover:\s*hover\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  for (const m of outsideHoverMedia.matchAll(/([^{}]*):hover\b[^{}]*\{/g)) looseHover.push(`${name}: ${m[0].trim().split("\n").pop()}`);
}
if (looseMotion.length) console.log("  写死的时长或曲线：\n  " + looseMotion.join("\n  "));
ok("主站动效的时长和曲线只用 sheji.css 的 --dur-*、--ease-* 和弹簧变量", looseMotion.length === 0);
if (looseHover.length) console.log("  没包在 (hover: hover) 里的悬停：\n  " + looseHover.join("\n  "));
ok("主站悬停样式只给能悬停的设备", looseHover.length === 0);
for (const page of ["index.html", "shufang.html", "yiyang.html", "404.html", "legal.html"]) {
  const t = readFileSync(join(root, page), "utf8");
  ok(`${page}：页头的主题脚本认天色`, t.includes("tmSkyDark"));
  ok(`${page}：没有“跟随系统”按钮`, !t.includes('data-ming="system"'));
}
for (const page of ["index.html", "shufang.html", "yiyang.html", "404.html"]) {
  const t = readFileSync(join(root, page), "utf8");
  ok(`${page}：主题按钮顺序是天色、浅色、深色`, /data-ming="sky"[\s\S]*?data-ming="light"[\s\S]*?data-ming="dark"/.test(t));
}
process.exit(failed ? 1 : 0);
