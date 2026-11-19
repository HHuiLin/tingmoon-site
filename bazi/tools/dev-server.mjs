// 本地模拟线上：静态文件 + /api/feedback（用 Miniflare 的本地 D1，数据存在 .dev-data/）。
// 用法：node tools/dev-server.mjs，然后打开 http://localhost:8792/try.html
// 只给本机测试用，不连 Cloudflare。

import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { buildUi } from "./build-ui.mjs";
import { onRequestPost } from "../functions/api/feedback.js";
import { onRequestPost as funnelPost } from "../functions/api/funnel.js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";
import { onRequest as accountRequest } from "../functions/api/account/[action].js";
import { onRequest as pairRequest } from "../functions/api/pair/[[path]].js";
import { onRequest as shelfRequest } from "../functions/api/shelf/[action].js";

const root = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.PORT || 8792);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

// 一个空 Worker，只是为了拿到本地 D1
const mf = new Miniflare({
  modules: true, script: "export default { fetch() { return new Response('') } }",
  d1Databases: ["DB"], d1Persist: join(root, ".dev-data"),
});
const DB = await mf.getD1Database("DB");
for (const stmt of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean)) {
  await DB.prepare(stmt).run();
}

// 默认和以前一样：不要登录，完整版可以直接预览。ACCOUNT=1 时走真实的登录和额度流程：验证码打印在这个窗口里，页面上有“模拟付款”
const ACCOUNT = process.env.ACCOUNT === "1";
const ENV = ACCOUNT
  ? { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", PAY_DEV: "1", ADMIN_TOKEN: process.env.ADMIN_TOKEN || "", ALIPAY_QR: process.env.ALIPAY_QR || "", SUPPORT_WECHAT: process.env.SUPPORT_WECHAT || "", SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || "" }
  : { DB, PAID_PREVIEW: "1", ADMIN_TOKEN: process.env.ADMIN_TOKEN || "local-dev" };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  // 付费内容 /api/content/<模块>：本机预览放行（PAID_PREVIEW=1），线上要过 paid/entitlement.js 的权限检查
  const content = url.pathname.match(/^\/api\/content\/([\w-]+)$/);
  const account = url.pathname.match(/^\/api\/account\/([\w-]+)$/);
  // 书房的读后感和讨论 /api/shelf/<动作>（读是 GET，写是 POST）
  const shelf = url.pathname.match(/^\/api\/shelf\/([\w-]+)$/);
  if (shelf) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}) });
    const r = await shelfRequest({ request, env: ENV, params: { action: shelf[1] } });
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  // 合盘邀请 /api/pair、/api/pair/<id>、/api/pair/<id>/<动作>
  const pair = url.pathname.match(/^\/api\/pair(?:\/([\w-]+)(?:\/(\w+))?)?$/);
  if (pair) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}) });
    const r = await pairRequest({ request, env: ENV, params: { path: pair.slice(1).filter(Boolean) } });
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  if (url.pathname === "/api/feedback" || url.pathname === "/api/funnel" || content || account) {
    if (req.method !== "POST" && !account) { res.writeHead(405).end(); return; }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}) });
    const r = account
      ? await accountRequest({ request, env: ENV, params: { action: account[1] } })
      : content
      ? await contentPost({ request, env: ENV, params: { module: content[1] } })
      : url.pathname === "/api/funnel"
      ? await funnelPost({ request, env: { DB } })
      : await onRequestPost({ request, env: { DB } });
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  // 和线上一样，不带 .html 的地址（/legal）也能打开
  let rel = decodeURIComponent(url.pathname === "/" ? "/try.html" : url.pathname);
  if (!extname(rel) && existsSync(join(root, rel + ".html"))) rel += ".html";
  const file = normalize(join(root, rel));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end("没有这个文件"); return; }
  // 页面是 src/ 里的小文件拼出来的：每次打开页面前先拼一遍，改了样式刷新就能看到。
  // 不设 no-store 时，浏览器会一直用旧的 try.html，刷新也对不上刚改的页面。
  if (file === join(root, "try.html")) buildUi({ extras: false });
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" }).end(readFileSync(file));
}).listen(PORT, "127.0.0.1", () => console.log(`本地测试地址：http://localhost:${PORT}/try.html`));
