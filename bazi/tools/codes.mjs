// 兑换码后台：生成、查、作废、对账。凭 ADMIN_TOKEN，和人工开通同一个口令。
//
//   node tools/codes.mjs make life 50 xhs-life-1     生成 50 个一生命书的码，批次名 xhs-life-1
//   node tools/codes.mjs find ABCD-EFGH-JKMN          查一个码：哪一批、用没用、兑换出的订单号
//   node tools/codes.mjs void ABCD-EFGH-JKMN 退款     作废一个没用过的码（平台上退了款）
//   node tools/codes.mjs void-batch xhs-life-1 外泄   整批作废没用过的码
//   node tools/codes.mjs stats                        每一批卖了多少、兑换了多少
//
// 运行后会问口令（ADMIN_TOKEN），输入时不显示。不要把口令写在命令里：会留在终端的历史记录里。
// 也可以先设环境变量 ADMIN_TOKEN，脚本就不再问。日常用 Telegram 机器人私聊里的 /make、/code、/codes 更方便。
//
// 默认连线上 https://bazi.tingmoon.com；本机测试加 --site http://localhost:8797（launch.json 的 bazi-pay，口令 local-pay-test）。
// make 可以加 --price 200 改平台售价（元），不加就用 engine/catalog.js 里的 shop。
// 码的原文只在生成这一次给出：写成两个文件，<批次>.codes.txt 一行一个（上传到平台的自动发货），<批次>.codes.csv 带商品和售价（自己留底）。
// 两个文件都在 .gitignore 里，不要提交，也不要发到聊天里。
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve, basename } from "node:path";
import { CODE_SKUS, CATALOG } from "../engine/catalog.js";

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const site = (flag("--site") || "https://bazi.tingmoon.com").replace(/\/$/, "");
const price = flag("--price");
const [cmd, ...rest] = argv;
// 口令只发到 https 的地址，本机测试例外：写错成 http 时不让口令在网上明文传
if (!/^https:\/\/[^/]+$/.test(site) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(site)) { console.error(`地址要用 https：${site}`); process.exit(1); }
const yuan = (fen) => "¥" + (fen / 100).toFixed(fen % 100 ? (fen % 10 ? 2 : 1) : 0);
const stop = (text) => { console.error(text); process.exit(1); };

const usage = `用法：
  node tools/codes.mjs make <商品> <数量> <批次名> [--price 元]
  node tools/codes.mjs find <兑换码>
  node tools/codes.mjs void <兑换码> [备注]
  node tools/codes.mjs void-batch <批次名> [备注]
  node tools/codes.mjs stats
能做兑换码的商品：${CODE_SKUS.map((id) => `${id}（${CATALOG[id].name}）`).join("、")}
运行后会问口令；本机加 --site http://localhost:8797`;
if (!cmd || cmd === "help") stop(usage);
const token = process.env.ADMIN_TOKEN || await askToken();
if (!token) stop("没有口令");

// 问口令，输入的字不显示在屏幕上
async function askToken() {
  if (!process.stdin.isTTY) return "";
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const prompt = "口令（输入时不显示）：";
  rl._writeToOutput = (text) => { if (text.includes(prompt)) process.stdout.write(prompt); };
  const answer = await new Promise((done) => rl.question(prompt, done));
  rl.close();
  process.stdout.write("\n");
  return answer.trim();
}

async function call(action, body = {}) {
  const res = await fetch(`${site}/api/account/${action}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) stop(`${res.status} ${j.error || "没有回复"}${j.code ? `（${j.code}）` : ""}`);
  return j;
}

if (cmd === "make") {
  const [sku, n, batch] = rest;
  if (!CODE_SKUS.includes(sku)) stop(`没有这个商品：${sku || "（没填）"}\n${usage}`);
  const count = Number(n);
  if (!batch) stop(usage);
  const saleFen = price == null ? undefined : Math.round(Number(price) * 100);
  const j = await call("code-make", { sku, count, batch, saleFen });
  // 批次名服务器校验过，这里再只取文件名部分：文件只会写在当前文件夹
  const base = resolve(process.cwd(), basename(j.batch));
  writeFileSync(`${base}.codes.txt`, j.codes.join("\n") + "\n");
  writeFileSync(`${base}.codes.csv`, "兑换码,商品,平台售价,批次\n" + j.codes.map((c) => `${c},${j.name},${j.saleFen / 100},${j.batch}`).join("\n") + "\n");
  console.log(`生成 ${j.codes.length} 个：${j.name}，平台售价 ${yuan(j.saleFen)}，批次 ${j.batch}`);
  console.log(`一行一个：${base}.codes.txt`);
  console.log(`留底：${base}.codes.csv`);
  if (j.codes.length < count) console.log(`少了 ${count - j.codes.length} 个，再生成一次补上`);
} else if (cmd === "find") {
  const { code: c } = await call("code-find", { code: rest[0] });
  const state = { new: "没用过", used: "已兑换", void: "已作废" }[c.status];
  console.log(`…${c.tail}  ${c.name}  ${yuan(c.saleFen)}  批次 ${c.batch}  ${state}`);
  if (c.orderId) console.log(`订单号 ${c.orderId}（${c.orderStatus === "paid" ? "已开通" : c.orderStatus === "revoked" ? "已撤回" : c.orderStatus || "找不到"}），兑换于 ${c.usedAt}`);
  if (c.voidAt) console.log(`作废于 ${c.voidAt}${c.note ? `：${c.note}` : ""}`);
} else if (cmd === "void" || cmd === "void-batch") {
  const [what, note] = rest;
  if (!what) stop(usage);
  const j = await call("code-void", cmd === "void" ? { code: what, note } : { batch: what, note });
  if (j.used) console.log(`这个码已经兑换，不能作废。要收回，撤回它的订单：订单号 ${j.orderId}`);
  else console.log(`作废了 ${j.voided} 个`);
} else if (cmd === "stats") {
  const { batches } = await call("code-stats");
  if (!batches.length) console.log("还没有生成过兑换码");
  for (const b of batches) console.log(`${b.batch}  ${b.name}  ${yuan(b.saleFen)}  共 ${b.total}，已兑换 ${b.used}（${yuan(b.usedFen)}），没用 ${b.new}，作废 ${b.void}`);
} else stop(usage);
