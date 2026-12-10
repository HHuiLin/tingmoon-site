import http from "node:http";
import { readFile, stat, mkdtemp, rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { mergeOldBaziKeys, oldBaziOrigin, moveBaziData } from "../web/shared/lib/bazi-move.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const bad = [];
const ok = (name, cond) => { if (!cond) bad.push(name); };

const memoryStore = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), all: () => Object.fromEntries(m) };
};
const OLD_HOLDER = "a".repeat(32);
const NEW_HOLDER = "b".repeat(32);
const OLD_OWN = JSON.stringify({ memberUntil: 0, charts: { k1: { life: 1 } }, pairs: {} });
const NEW_OWN_BOUGHT = JSON.stringify({ memberUntil: 0, charts: { k2: { year: 1 } }, pairs: {} });
const OLD = {
  "bazi-pay-holder": OLD_HOLDER, "bazi-own-v1": OLD_OWN, "bazi-pay-out": "2026-11-01",
  "bazi-mine-v1": "old-mine", "bazi-pair-v1": "old-pairs", "bazi-life-at-k1": "3",
  "bazi-first-seen": "2026-03-01", "bazi-last-seen": "2026-11-30", "tm-theme": "dark",
};

{
  const s = memoryStore();
  mergeOldBaziKeys(s, OLD);
  const a = s.all();
  ok("新地址什么都没有：凭证、开通记录、命盘、读到的位置都搬过来", a["bazi-pay-holder"] === OLD_HOLDER && a["bazi-own-v1"] === OLD_OWN && a["bazi-pay-out"] === "2026-11-01" && a["bazi-mine-v1"] === "old-mine" && a["bazi-life-at-k1"] === "3");
  ok("不搬 bazi- 以外的键", !("tm-theme" in a));
}
{
  const s = memoryStore({ "bazi-pay-holder": NEW_HOLDER, "bazi-own-v1": JSON.stringify({ memberUntil: 0, charts: {}, pairs: {} }), "bazi-pay-out": "new-out" });
  mergeOldBaziKeys(s, OLD);
  const a = s.all();
  ok("新地址有凭证但没开通过：换成旧凭证，开通记录跟着旧凭证", a["bazi-pay-holder"] === OLD_HOLDER && a["bazi-own-v1"] === OLD_OWN && a["bazi-pay-out"] === "2026-11-01");
}
{
  const s = memoryStore({ "bazi-pay-holder": NEW_HOLDER, "bazi-own-v1": NEW_OWN_BOUGHT });
  mergeOldBaziKeys(s, OLD);
  const a = s.all();
  ok("新地址开通过：留新凭证和新开通记录，旧的 bazi-pay-out 也不写", a["bazi-pay-holder"] === NEW_HOLDER && a["bazi-own-v1"] === NEW_OWN_BOUGHT && !("bazi-pay-out" in a));
}
{
  const s = memoryStore({ "bazi-pay-holder": NEW_HOLDER, "bazi-pay-wait": JSON.stringify([{ id: "o1" }]) });
  mergeOldBaziKeys(s, OLD);
  ok("新地址有等开通的订单：留新凭证", s.all()["bazi-pay-holder"] === NEW_HOLDER);
}
{
  const s = memoryStore({ "bazi-mine-v1": "new-mine", "bazi-life-at-k1": "9", "bazi-first-seen": "2026-12-10", "bazi-last-seen": "2026-12-10" });
  mergeOldBaziKeys(s, OLD);
  const a = s.all();
  ok("命盘、读到的位置、其余键：新地址有就留新的", a["bazi-mine-v1"] === "new-mine" && a["bazi-life-at-k1"] === "9" && a["bazi-last-seen"] === "2026-12-10" && a["bazi-pair-v1"] === "old-pairs");
  ok("第一次来的日子取两边更早的", a["bazi-first-seen"] === "2026-03-01");
}
{
  const s = memoryStore({ "bazi-first-seen": "2026-12-10" });
  mergeOldBaziKeys(s, { "bazi-first-seen": "old" });
  ok("旧地址记的是“很早以前”时，按更早算", s.all()["bazi-first-seen"] === "old");
}
ok("旧地址按新地址推出来", oldBaziOrigin({ protocol: "https:", hostname: "linyii.xin", port: "" }) === "https://bazi.linyii.xin" && oldBaziOrigin({ protocol: "https:", hostname: "www.linyii.xin", port: "" }) === "https://bazi.linyii.xin");

const movePage = readFileSync(join(root, "bazi/move.html"), "utf8");
ok("搬家页只发给写明的新地址，不用 *", movePage.includes('["https://linyii.xin", "https://www.linyii.xin"]') && !/postMessage\([^)]*["']\*["']/.test(movePage));
{
  const posted = [];
  const blockedStorage = { get length() { throw new Error("SecurityError"); } };
  vm.runInNewContext(movePage.replace(/^[\s\S]*<script>|<\/script>[\s\S]*$/g, ""), {
    location: { hostname: "bazi.linyii.xin", port: "", protocol: "https:" },
    localStorage: blockedStorage, window: {}, parent: { postMessage: (m, to) => posted.push([m, to]) },
  });
  ok("旧地址读不到本机记录时，搬家页说读不到，不发空的记录", posted.length === 2 && posted.every(([m]) => m.unreadable === true && !("keys" in m)));
}
const fakeNewSite = () => {
  let onMessage = null;
  const frame = { contentWindow: {}, style: {}, setAttribute() {}, remove() {} };
  const store = memoryStore();
  const win = {
    localStorage: store, location: { hostname: "linyii.xin", protocol: "https:", port: "" },
    document: { createElement: () => frame, body: { appendChild() {} } },
    addEventListener: (t, f) => { if (t === "message") onMessage = f; }, removeEventListener() {},
    setTimeout: () => 1, clearTimeout() {}, fetch: () => Promise.resolve(),
  };
  const done = moveBaziData(win);
  return { store, done, send: (data) => onMessage({ origin: "https://bazi.linyii.xin", source: frame.contentWindow, data }) };
};
{
  const site = fakeNewSite();
  site.send({ type: "bazi-move", v: 1, unreadable: true });
  ok("旧地址读不到时不记“搬过了”，下次打开再搬", (await site.done) === "unreadable" && !site.store.getItem("bazi-moved-v1"));
  const empty = fakeNewSite();
  empty.send({ type: "bazi-move", v: 1, keys: {} });
  ok("旧地址确实没有记录时记“搬过了”", (await empty.done) === "empty" && !!empty.store.getItem("bazi-moved-v1"));
}
const mainBuild = readFileSync(join(root, "tools/build-main.mjs"), "utf8");
ok("新地址的安全策略只多放行旧地址的搬家页", /frame-src https:\/\/bazi\.linyii\.xin;/.test(mainBuild) && !mainBuild.includes("id.linyii.xin"));

if (bad.length) { console.log("失败  搬家规则\n  - " + bad.join("\n  - ")); process.exit(1); }

const DIST = resolve(root, "dist");
if (!existsSync(join(DIST, "bazi/index.html"))) { console.log("失败  搬家检查：dist/bazi/ 不存在，先运行 node tools/build-main.mjs"); process.exit(1); }
const CANDIDATES = [process.env.BROWSER,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"].filter(Boolean);
const exe = CANDIDATES.find((p) => existsSync(p));
if (!exe) { console.log("通过  搬家规则；跳过浏览器里的搬家检查（电脑上没找到 Chrome 或 Edge）"); process.exit(0); }

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".webp": "image/webp" };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/")) { res.writeHead(204).end(); return; }
  if (req.headers.host?.startsWith("bazi.")) {
    if (url.pathname === "/move") { res.writeHead(200, { "content-type": TYPES[".html"] }).end(await readFile(join(root, "bazi/move.html"))); return; }
    res.writeHead(200, { "content-type": TYPES[".txt"] }).end("旧地址");
    return;
  }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith("/")) p += "index.html";
  else if (!extname(p) && existsSync(join(DIST, p + ".html"))) p += ".html";
  const file = join(DIST, p);
  if (!file.startsWith(DIST) || !existsSync(file) || !(await stat(file)).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" }).end(await readFile(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const NEW = `http://anshi.test:${port}`;
const OLD_SITE = `http://bazi.anshi.test:${port}`;

const profile = await mkdtemp(join(tmpdir(), "bazi-move-"));
const dbgPort = 9900 + Math.floor(Math.random() * 400);
const proc = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--no-proxy-server", "--host-resolver-rules=MAP anshi.test 127.0.0.1, MAP bazi.anshi.test 127.0.0.1", `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const done = async (code, msg) => { console.log(msg); try { proc.kill(); } catch {} server.close(); await new Promise((r) => setTimeout(r, 300)); await rm(profile, { recursive: true, force: true }).catch(() => {}); process.exit(code); };
setTimeout(() => done(1, "失败  搬家检查超时"), 60000).unref();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = null;
for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json(); } catch { await sleep(200); } }
const tab = targets?.find((t) => t.type === "page");
if (!tab) await done(1, "失败  搬家检查：浏览器没能启动");
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0;
const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
const open = async (url) => { await send("Page.navigate", { url }); await sleep(300); for (let i = 0; i < 50 && (await evalJs("document.readyState")) !== "complete"; i++) await sleep(100); };
const fill = (data) => evalJs(`localStorage.clear(); Object.entries(${JSON.stringify(data)}).forEach(([k, v]) => localStorage.setItem(k, v)); true`);
const storage = () => evalJs("JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])))").then(JSON.parse);
const waitFor = async (expr, ms = 8000) => { for (let t = 0; t < ms; t += 150) { if (await evalJs(expr)) return true; await sleep(150); } return false; };
await send("Page.enable");

const MARK = { cols: ["年", "月", "日", "时"].map((l) => ({ l, g: "甲", z: "子", gs: "比肩", zs: "正印" })), day: "甲", start: 3 };
const OLD_IN_BROWSER = { ...OLD, "bazi-mine-v1": JSON.stringify({ v: 1, mark: MARK }) };

await open(`${OLD_SITE}/`);
await fill(OLD_IN_BROWSER);
await open(`${NEW}/robots.txt`);
await fill({ "bazi-pay-holder": NEW_HOLDER, "bazi-first-seen": "2026-12-10" });
await open(`${NEW}/bazi/`);
if (!(await waitFor(`!!localStorage.getItem("bazi-moved-v1")`))) await done(1, "失败  搬家检查：打开 /bazi/ 后没有搬过来（同一主域名下的 iframe 没读到旧地址的数据）");
const after = await storage();
const problems = [];
if (after["bazi-pay-holder"] !== OLD_HOLDER) problems.push("凭证没换成旧地址的");
if (after["bazi-own-v1"] !== OLD_OWN) problems.push("开通记录没跟着旧凭证");
if (after["bazi-mine-v1"] !== OLD_IN_BROWSER["bazi-mine-v1"]) problems.push("命盘没搬过来");
if (after["bazi-first-seen"] !== "2026-03-01") problems.push("第一次来的日子没取更早的");
if (await evalJs(`!!document.querySelector('iframe[src$="/move"]')`)) problems.push("搬完 iframe 没拿掉");

await open(`${NEW}/robots.txt`);
await fill({});
await open(`${NEW}/`);
if (!(await waitFor(`!!localStorage.getItem("bazi-moved-v1")`))) problems.push("首页空闲时没有搬");
else if (!(await waitFor(`!!document.querySelector(".pillars-frame.has-mark")`, 3000))) problems.push("首页搬完没有显示四柱");

await open(`${NEW}/robots.txt`);
await fill({ "bazi-moved-v1": "2026-12-01" });
await open(`${NEW}/bazi/`);
await sleep(800);
if ((await evalJs(`localStorage.getItem("bazi-moved-v1")`)) !== "2026-12-01" || (await evalJs(`!!document.querySelector('iframe[src$="/move"]') || localStorage.getItem("bazi-pay-holder") === "${OLD_HOLDER}"`))) problems.push("搬过一次以后又搬了");

if (problems.length) await done(1, "失败  搬家检查\n  - " + problems.join("\n  - "));
await done(0, "通过  搬家：规则和浏览器里的旧地址到新地址（/bazi/ 启动前、首页空闲时）都对");
