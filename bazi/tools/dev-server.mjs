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
const repoRoot = join(root, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
const BAZI_REDIRECTS = { "/bazi": "/bazi/", "/bazi/try.html": "/bazi/", "/bazi/try": "/bazi/", "/bazi/ci.html": "/bazi/ci" };
const SHARED_FROM_REPO_ROOT = new Set(["/assets/zhanghao.js", "/assets/zhanghao.css", "/favicon.svg", "/favicon-32.png", "/apple-touch-icon.png", "/icon-512.png"]);

async function openLocalDb() {
  const emptyWorkerForLocalD1 = new Miniflare({
    modules: true, script: "export default { fetch() { return new Response('') } }",
    d1Databases: ["DB"], d1Persist: process.env.DEV_DATA || join(root, ".dev-data"),
  });
  const DB = await emptyWorkerForLocalD1.getD1Database("DB");
  await DB.prepare("CREATE TABLE IF NOT EXISTS dev_applied_migrations (name TEXT PRIMARY KEY)").run();
  const appliedMigrations = new Set((await DB.prepare("SELECT name FROM dev_applied_migrations").all()).results.map((r) => r.name));
  for (const file of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    if (appliedMigrations.has(file)) continue;
    const statements = readFileSync(join(root, "migrations", file), "utf8").replace(/--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
    for (const stmt of statements) await DB.prepare(stmt).run();
    await DB.prepare("INSERT INTO dev_applied_migrations (name) VALUES (?)").bind(file).run();
  }
  return DB;
}

async function toFetchRequest(req, url) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return new Request(url, { method: req.method, headers: req.headers, ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}) });
}

async function sendFetchResponse(res, r) {
  res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
}

function sendFile(res, file) {
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" }).end(readFileSync(file));
}

function baziFileOf(pathname) {
  let rel = decodeURIComponent(pathname.slice("/bazi".length));
  if (rel === "/") rel = "/try.html";
  if (!extname(rel) && existsSync(join(root, rel + ".html"))) rel += ".html";
  const file = normalize(join(root, rel));
  if (!file.startsWith(root) ||!existsSync(file) || !statSync(file).isFile()) return null;
  return file;
}

export async function createBaziDev() {
  const DB = await openLocalDb();
  const accountFlow = process.env.ACCOUNT === "1";
  const ENV = accountFlow
    ? { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", ADMIN_TOKEN: process.env.ADMIN_TOKEN || "", ALIPAY_QR: process.env.ALIPAY_QR || "", SUPPORT_WECHAT: process.env.SUPPORT_WECHAT || "", SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || "" }
    : { DB, PAID_PREVIEW: "1", ADMIN_TOKEN: process.env.ADMIN_TOKEN || "local-dev" };

  async function handleApi(req, res, url) {
    const content = url.pathname.match(/^\/api\/content\/([\w-]+)$/);
    const account = url.pathname.match(/^\/api\/account\/([\w-]+)$/);
    const shelf = url.pathname.match(/^\/api\/shelf\/([\w-]+)$/);
    if (shelf) {
      await sendFetchResponse(res, await shelfRequest({ request: await toFetchRequest(req, url), env: ENV, params: { action: shelf[1] } }));
      return true;
    }
    const pair = url.pathname.match(/^\/api\/pair(?:\/([\w-]+)(?:\/(\w+))?)?$/);
    if (pair) {
      await sendFetchResponse(res, await pairRequest({ request: await toFetchRequest(req, url), env: ENV, params: { path: pair.slice(1).filter(Boolean) } }));
      return true;
    }
    if (url.pathname === "/api/feedback" || url.pathname === "/api/funnel" || content || account) {
      if (req.method !== "POST" && !account) { res.writeHead(405).end(); return true; }
      const request = await toFetchRequest(req, url);
      const r = account
        ? await accountRequest({ request, env: ENV, params: { action: account[1] } })
        : content
        ? await contentPost({ request, env: ENV, params: { module: content[1] } })
        : url.pathname === "/api/funnel"
        ? await funnelPost({ request, env: { DB } })
        : await onRequestPost({ request, env: { DB } });
      await sendFetchResponse(res, r);
      return true;
    }
    return false;
  }

  async function handle(req, res, url) {
    if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);
    if (BAZI_REDIRECTS[url.pathname]) {
      res.writeHead(301, { location: BAZI_REDIRECTS[url.pathname] + url.search }).end();
      return true;
    }
    if (url.pathname === "/move" || url.pathname === "/move.html") { sendFile(res, join(root, "move.html")); return true; }
    if (SHARED_FROM_REPO_ROOT.has(url.pathname)) { sendFile(res, join(repoRoot, url.pathname)); return true; }
    if (!url.pathname.startsWith("/bazi/")) return false;
    const file = baziFileOf(url.pathname);
    if (!file) { res.writeHead(404).end("没有这个文件"); return true; }
    if (file === join(root, "try.html")) buildUi({ withStaticPages: false });
    sendFile(res, file);
    return true;
  }

  return { handle, accountFlow };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PORT = Number(process.env.PORT || 8792);
  const { handle, accountFlow } = await createBaziDev();
  createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/") { res.writeHead(302, { location: "/bazi/" }).end(); return; }
    if (!(await handle(req, res, url))) res.writeHead(404).end("没有这个文件");
  }).listen(PORT, "127.0.0.1", () => {
    console.log(`本地测试地址：http://localhost:${PORT}/bazi/（只有白话命书，主站用仓库根目录的 npm run preview；不连 Cloudflare，本地数据库在 .dev-data/）`);
    console.log(accountFlow
      ? "ACCOUNT=1：走真实的登录和付款流程，验证码打印在这个窗口里，付款后用 /bazi/admin.html 开通"
      : "不要登录，完整版可以直接预览；要走真实的登录和付款流程，用 ACCOUNT=1 启动");
  });
}
