import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r/g, "");
const bad = [];

for (const f of ["zhanghao.js", "zhanghao.css"]) {
  if (read(`assets/${f}`) !== read(`bazi/vendor/${f}`)) bad.push(`账号组件 ${f} 两份不一样：在 bazi/ 里跑 node tools/sync-zhanghao.mjs`);
}
if (/tingmoon\.com|tingmoon\\\.com/.test(read("assets/zhanghao.js"))) {
  bad.push("assets/zhanghao.js 里还留着旧域名 tingmoon.com，要改成 linyii.xin");
}

const wx = read("assets/lianxi.js").match(/WEIXIN = "([^"]+)"/)?.[1];
const wx2 = read("bazi/wrangler.jsonc").match(/"SUPPORT_WECHAT":\s*"([^"]+)"/)?.[1];
if (!wx || wx !== wx2) bad.push(`微信号不一致：lianxi.js 是 ${wx}，bazi/wrangler.jsonc 是 ${wx2}`);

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
for (const page of ["index.html", "shufang.html", "yiyang.html", "404.html", "legal.html"]) {
  const t = read(page);
  if (!t.includes(`content="${papers[0]}"`) || !t.includes(`content="${papers[1]}"`)) bad.push(`${page} 顶部的主题色要和 assets/sheji.css 的纸色一样`);
}
const banned = [...new Set([papers[0], papers[1], zhu[0], zhu[1]])];
const sources = [
  "src/index/styles/01-fonts-theme.css", "src/shufang/styles/01-base.css", "src/shufang/styles/02-theme.css",
  "src/yiyang/styles/01-base.css", "src/yiyang/styles/02-theme.css",
  "bazi/src/styles/01-layout.css", "bazi/src/ui/00-setup.js",
  "src/index/ui/02-calendar-yiyang.js", "src/shufang/ui/02-data-layout.js",
];
for (const f of sources) {
  const hit = banned.filter((c) => read(f).includes(c));
  if (hit.length) bad.push(`${f} 又写了颜色 ${hit.join("、")}。只改 assets/sheji.css`);
}

if (bad.length) { console.log("失败"); bad.forEach((m) => console.log(" - " + m)); process.exit(1); }
console.log(`通过  共用文件一致：账号组件 2 个、微信号 ${wx}、书单 ${shu.length} 本、设计色一份`);
