// 主站和八字站在同一个仓库里，有三样东西两边都要用，必须保持一致。这里逐样对一遍，不一致就说清楚怎么补：
//   1. 账号组件：assets/zhanghao.{js,css}（源文件）和 bazi/vendor/ 里的那份
//   2. 微信号：assets/lianxi.js 的 WEIXIN 和 bazi/wrangler.jsonc 的 SUPPORT_WECHAT
//   3. 书房书单：assets/shufang.json 和 bazi/server/shelf-books.js
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r/g, "");
const bad = [];

for (const f of ["zhanghao.js", "zhanghao.css"]) {
  if (read(`assets/${f}`) !== read(`bazi/vendor/${f}`)) bad.push(`账号组件 ${f} 两份不一样：在 bazi/ 里跑 node tools/sync-zhanghao.mjs`);
}

const wx = read("assets/lianxi.js").match(/WEIXIN = "([^"]+)"/)?.[1];
const wx2 = read("bazi/wrangler.jsonc").match(/"SUPPORT_WECHAT":\s*"([^"]+)"/)?.[1];
if (!wx || wx !== wx2) bad.push(`微信号不一致：lianxi.js 是 ${wx}，bazi/wrangler.jsonc 是 ${wx2}`);

const shu = JSON.parse(read("assets/shufang.json")).shu;
const want = Object.fromEntries(shu.map((b) => [b.id, b.ming]));
// 书号表是生成的 ES 模块，这里按文本读，不用 import（根目录没有 type: module，import 会报警告）
const BOOKS = Object.fromEntries([...read("bazi/server/shelf-books.js").matchAll(/"([a-z0-9-]+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
const a = JSON.stringify(Object.entries(want).sort()), b = JSON.stringify(Object.entries(BOOKS).sort());
if (a !== b) bad.push("书房书单和八字站服务器上的书号对不上：在 bazi/ 里跑 node tools/sync-shelf-books.mjs，再部署八字站");

if (bad.length) { console.log("失败"); bad.forEach((m) => console.log(" - " + m)); process.exit(1); }
console.log(`通过  共用文件一致：账号组件 2 个、微信号 ${wx}、书单 ${shu.length} 本`);
