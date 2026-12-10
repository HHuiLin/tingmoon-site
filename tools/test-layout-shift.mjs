import http from "node:http";
import { readFile, stat, mkdtemp, rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

if (process.argv.length > 2) {
  console.error("用法：先 node tools/build-main.mjs，再 node tools/test-layout-shift.mjs");
  process.exit(2);
}

const DIST = resolve(fileURLToPath(new URL("../dist", import.meta.url)));
const indexHtml = join(DIST, "index.html");
if (!existsSync(indexHtml) || !readFileSync(indexHtml, "utf8").includes('data-page="landing"')) {
  console.log("失败  布局偏移检查：dist/ 里不是新主站，先运行 node tools/build-main.mjs");
  process.exit(1);
}

const CANDIDATES = [process.env.BROWSER,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"].filter(Boolean);
const exe = CANDIDATES.find((p) => existsSync(p));
if (!exe) { console.log("跳过  布局偏移检查（电脑上没找到 Edge 或 Chrome）"); process.exit(0); }

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ics": "text/calendar", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml" };
const ZIP = new Set([".html", ".js", ".css", ".json", ".svg", ".txt", ".xml"]);

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  else if (!extname(p) && existsSync(join(DIST, p + ".html"))) p += ".html";
  let file = join(DIST, p), status = 200;
  if (!file.startsWith(DIST) || !existsSync(file) || !(await stat(file)).isFile()) { file = join(DIST, "404.html"); status = 404; }
  const ext = extname(file);
  let body = await readFile(file);
  const headers = { "content-type": TYPES[ext] || "application/octet-stream", "cache-control": "no-store" };
  if (ZIP.has(ext)) { body = gzipSync(body); headers["content-encoding"] = "gzip"; }
  res.writeHead(status, headers);
  res.end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const profile = await mkdtemp(join(tmpdir(), "layout-shift-"));
const dbgPort = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${profile}`, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const done = async (code, msg) => { if (msg) console.log(msg); try { proc.kill(); } catch {} server.close(); await new Promise((r) => setTimeout(r, 400)); await rm(profile, { recursive: true, force: true }).catch(() => {}); process.exit(code); };
setTimeout(() => done(1, "失败  布局偏移检查超时（浏览器没有按时给出结果）"), 270000).unref();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = null;
for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json(); } catch { await sleep(200); } }
const tab = targets && targets.find((t) => t.type === "page");
if (!tab) await done(1, "失败  布局偏移检查：浏览器没能启动");
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0;
const wait = new Map();
const inflight = new Set();
const keepaliveApiNeverReportsFinished = (url) => new URL(url).pathname.startsWith("/api/");
let lastNet = 0;
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); return; }
  if (d.method === "Network.requestWillBeSent") { if (keepaliveApiNeverReportsFinished(d.params.request.url)) return; inflight.add(d.params.requestId); lastNet = Date.now(); }
  else if (d.method === "Network.loadingFinished" || d.method === "Network.loadingFailed") { inflight.delete(d.params.requestId); lastNet = Date.now(); }
};
const send = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;

const WATCH_SHIFTS = `(() => {
  window.__shifts = [];
  const name = (n) => !n || !n.tagName ? "?" : n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") + (n.classList && n.classList.length ? "." + [...n.classList].slice(0, 2).join(".") : "");
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput || e.value <= 0) continue;
      window.__shifts.push({ value: e.value, at: Math.round(e.startTime), from: (e.sources || []).map((s) => name(s.node)).join("、") });
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

await send("Page.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
await send("Page.addScriptToEvaluateOnNewDocument", { source: WATCH_SHIFTS });

async function settle() {
  for (let i = 0; i < 100; i++) {
    await sleep(150);
    const ready = await evalJs(`document.readyState === "complete" && document.fonts.status === "loaded"`);
    if (ready && inflight.size === 0 && Date.now() - lastNet > 800) return;
  }
}

async function click(selector) {
  const box = await evalJs(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!box) return false;
  await sleep(300);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  return true;
}

async function key(k) {
  for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: k === "Escape" ? 27 : 0 });
}

async function scrollThrough() {
  const h = await evalJs("document.documentElement.scrollHeight");
  for (let y = 0; y <= h; y += 400) { await evalJs(`scrollTo(0, ${y})`); await sleep(120); }
  await sleep(400);
  await evalJs("scrollTo(0, 0)");
}

const FLOWS = {
  "/": async () => { await scrollThrough(); },
  "/shufang": async () => {
    if (!(await click(".desk-book"))) return "没找到能点开的书";
    await sleep(1200);
    await settle();
    if (!(await evalJs(`!!document.querySelector(".reader")`))) return "点了书，书页没打开";
    await key("Escape");
    await sleep(600);
    await scrollThrough();
  },
  "/yiyang": async () => {
    if (!(await click(".term:not(.is-current)"))) return "没找到别的节气";
    await sleep(1200);
    await scrollThrough();
  },
  "/legal": async () => { await scrollThrough(); },
  "/gengxin": async () => { await scrollThrough(); },
  "/meiyou-zhe-yi-ye": async () => {},
  "/bazi/": async () => { await scrollThrough(); },
  "/bazi/legal": async () => { await scrollThrough(); },
};

const SIZES = [
  { label: "电脑 1440", width: 1440, height: 900, mobile: false },
  { label: "手机 375", width: 375, height: 812, mobile: true },
];
const VISITORS = [
  { label: "新访客", storage: {} },
  { label: "登录的老访客", storage: { "tm-id-hint": "1", "tingmoon:lai": "2026-01-01", "tingmoon:shufang": "2026-01-01" } },
];

const bad = [];
let runs = 0;
for (const size of SIZES) {
  await send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile });
  for (const visitor of VISITORS) {
    for (const [path, flow] of Object.entries(FLOWS)) {
      await send("Page.navigate", { url: `${base}/robots.txt` });
      await settle();
      await evalJs(`localStorage.clear(); sessionStorage.clear(); Object.entries(${JSON.stringify(visitor.storage)}).forEach(([k, v]) => localStorage.setItem(k, v)); true`);
      await send("Page.navigate", { url: base + path });
      await settle();
      const problem = await flow();
      await sleep(1500);
      const shifts = (await evalJs("window.__shifts")) || [];
      runs++;
      const where = `${size.label} · ${visitor.label} · ${path}`;
      if (problem) bad.push(`${where}：${problem}`);
      for (const s of shifts) bad.push(`${where}：${s.at} ms 时偏移 ${s.value.toFixed(4)}，来自 ${s.from || "（浏览器没给出元素）"}`);
    }
  }
}

if (bad.length) await done(1, "失败  布局偏移检查（要求 0 偏移）\n  - " + bad.join("\n  - "));
await done(0, `通过  布局偏移检查：慢网、关缓存，${runs} 次加载和主要操作都没有偏移`);
