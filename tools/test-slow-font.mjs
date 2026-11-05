// 慢字体检查：模拟“字体很久才下载完”，确认颐养页的“当令”册页不会塌成一条细边。
// 为什么：2026-11-05 有访客在 Edge 上、网速慢时，册页外框被量成 8 像素宽，要等字体下完才恢复；这个问题在本机（字体秒到）永远看不到。
// 怎么做：开一个本机小服务器，把 .woff2 字体故意拖慢 6 秒；用电脑上的 Edge 或 Chrome（无界面）打开颐养页，
//   在字体还没到的时候量一次册页，字体到了以后再量一次，两次都要是正常宽度。
// 没找到 Edge / Chrome 就跳过（不算失败）。用法：node tools/test-slow-font.mjs；换站点文件夹测：SITE_ROOT=某个文件夹 node tools/test-slow-font.mjs
import http from "node:http";
import { readFile, stat, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SITE_ROOT || fileURLToPath(new URL("..", import.meta.url)));
const DELAY = 6000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".ics": "text/calendar" };
const CANDIDATES = [process.env.BROWSER,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"].filter(Boolean);
const exe = CANDIDATES.find((p) => existsSync(p));
if (!exe) { console.log("跳过  慢字体检查（电脑上没找到 Edge 或 Chrome）"); process.exit(0); }

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p !== "/" && !extname(p) && existsSync(join(ROOT, p + ".html"))) p += ".html";
  if (p === "/") p = "/index.html";
  const file = join(ROOT, p);
  try {
    if (!file.startsWith(ROOT) || !(await stat(file)).isFile()) throw 0;
    if (p.endsWith(".woff2")) await new Promise((r) => setTimeout(r, DELAY));
    res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end("no"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const sitePort = server.address().port;

const profile = await mkdtemp(join(tmpdir(), "slowfont-"));
const dbgPort = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${profile}`, "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
const done = async (code, msg) => { if (msg) console.log(msg); try { proc.kill(); } catch {} server.close(); await new Promise((r) => setTimeout(r, 400)); await rm(profile, { recursive: true, force: true }).catch(() => {}); process.exit(code); };
setTimeout(() => done(1, "失败  慢字体检查超时（浏览器没有按时给出结果）"), 55000).unref();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = null;
for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json(); } catch { await sleep(200); } }
const page = targets && targets.find((t) => t.type === "page");
if (!page) await done(1, "失败  慢字体检查：浏览器没能启动");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true })).result?.value;

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `http://127.0.0.1:${sitePort}/yiyang` });

const MEASURE = `(() => { const w = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().width) : -1; };
  return { fonts: document.fonts.status, kids: document.getElementById("ce-nei") ? document.getElementById("ce-nei").children.length : 0, ye: w("#ce-ye"), kuang: w(".ce-kuang"), nei: w("#ce-nei") }; })()`;
let m1 = null;
for (let i = 0; i < 40; i++) { await sleep(200); m1 = await evalJs(MEASURE); if (m1 && m1.kids > 0) break; }
if (!m1 || !m1.kids) await done(1, "失败  慢字体检查：颐养页没有排出“当令”册页内容（量到：" + JSON.stringify(m1) + "）");
// 此时字体还在下载（被拖慢了 6 秒）
const wasLoading = m1.fonts === "loading";
const ok = (m) => m.nei > 200 && m.kuang >= m.nei * 0.9 && m.ye >= m.kuang;
const bad = [];
if (!ok(m1)) bad.push(`字体还没到时：外框 ${m1.kuang}px、册页 ${m1.ye}px，里面的字占 ${m1.nei}px（外框应该和里面一样宽）`);
let m2 = null;
for (let i = 0; i < 70; i++) { await sleep(200); m2 = await evalJs(MEASURE); if (m2 && m2.fonts === "loaded") break; }
if (!m2 || m2.fonts !== "loaded") bad.push("字体一直没下载完（检查超时）");
else if (!ok(m2)) bad.push(`字体到了以后：外框 ${m2.kuang}px、册页 ${m2.ye}px，里面的字占 ${m2.nei}px`);
if (bad.length) await done(1, "失败  慢字体检查\n  - " + bad.join("\n  - "));
await done(0, `通过  慢字体检查：字体拖慢 ${DELAY / 1000} 秒，${wasLoading ? "字体还没到时" : "（字体到得比测量快，没测到下载中那一刻）"}和到了以后，册页都是正常宽度（${m2.ye}px）`);
