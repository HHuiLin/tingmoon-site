import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r/g, "");
const bad = [];

for (const f of ["zhanghao.js", "zhanghao.css"]) {
  if (existsSync(join(root, "bazi/vendor", f))) bad.push(`bazi/vendor/${f} 又出现了：账号组件只留 assets/${f} 一份，白话命书也用它`);
}
if (!read("bazi/try.html").includes('src="/assets/zhanghao.js"')) bad.push("bazi/try.html 要用主站的登录组件 /assets/zhanghao.js");
if (/tingmoon\.com|tingmoon\\\.com/.test(read("assets/zhanghao.js"))) {
  bad.push("assets/zhanghao.js 里还留着旧域名 tingmoon.com，要改成 linyii.xin");
}

const wx = read("web/shared/components/SiteFooter.svelte").match(/WECHAT_ID = "([^"]+)"/)?.[1];
const wx2 = read("bazi/wrangler.jsonc").match(/"SUPPORT_WECHAT":\s*"([^"]+)"/)?.[1];
if (!wx || wx !== wx2) bad.push(`微信号不一致：SiteFooter.svelte 是 ${wx}，bazi/wrangler.jsonc 是 ${wx2}`);

const shu = JSON.parse(read("assets/shufang.json")).shu;
const want = Object.fromEntries(shu.map((b) => [b.id, b.ming]));
const BOOKS = Object.fromEntries([...read("bazi/server/shelf-books.js").matchAll(/"([a-z0-9-]+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
const a = JSON.stringify(Object.entries(want).sort()), b = JSON.stringify(Object.entries(BOOKS).sort());
if (a !== b) bad.push("书房书单和八字站服务器上的书号对不上：在 bazi/ 里跑 node tools/sync-shelf-books.mjs，再部署八字站");

const DENGXIA_RULE = /^\.dengxia \{[^}]*\}\n/m;
const sheji = read("assets/sheji.css").replace(DENGXIA_RULE, "");
const papers = [...sheji.matchAll(/--paper:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1]);
const zhu = [...sheji.matchAll(/--zhu:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1]);
const darkBlocks = [...sheji.matchAll(/color-scheme: dark;([^}]*)\}/g)].map((m) => m[1].replace(/\s+/g, " ").trim());
if (papers.length !== 3 || zhu.length !== 3 || darkBlocks.length !== 2 || darkBlocks[0] !== darkBlocks[1]) {
  bad.push("assets/sheji.css 的深色要写两遍（跟随系统、手动选深色），并且每个变量都一样");
}
const newPaper = read("web/shared/styles/tokens.css").match(/--bg:\s*(#[0-9A-Fa-f]{6})/)?.[1];
if (!newPaper || !read("tools/build-main.mjs").includes(`name="theme-color" content="${newPaper}"`)) bad.push(`新主站页头的 theme-color 要和 web/shared/styles/tokens.css 浅色的 --bg（${newPaper}）一样`);
const banned = [...new Set([papers[0], papers[1], zhu[0], zhu[1]])];
const sources = ["bazi/src/styles/01-layout.css", "bazi/src/ui/00-setup.js"];
for (const f of sources) {
  const hit = banned.filter((c) => read(f).includes(c));
  if (hit.length) bad.push(`${f} 又写了颜色 ${hit.join("、")}。只改 assets/sheji.css`);
}

if (bad.length) { console.log("失败"); bad.forEach((m) => console.log(" - " + m)); process.exit(1); }
console.log(`通过  共用文件一致：账号组件 2 个、微信号 ${wx}、书单 ${shu.length} 本、八字站设计色一份、新主站页头色 ${newPaper}`);
