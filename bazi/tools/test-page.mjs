import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const CANDIDATES = [process.env.BROWSER,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].filter(Boolean);
const exe = CANDIDATES.find((p) => existsSync(p));
if (!exe) { console.log("跳过  页面检查（电脑上没找到 Chrome 或 Edge）"); process.exit(0); }

const SAVED_CHART = { v: 1, raw: { calendar: "solar", date: { year: 1995, month: 1, day: 1 }, timeMode: "shichen", sex: "女", shichen: "午" }, ts: 1794331309402 };
const PILLARS = ["甲", "戌", "丙", "子", "壬", "辰", "午"];
const TABS = ["八字测算", "完整命盘", "一生", "年书", "合盘"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sitePort = 20000 + Math.floor(Math.random() * 20000);
const devData = await mkdtemp(join(tmpdir(), "bazi-page-db-"));
const server = spawn(process.execPath, ["tools/dev-server.mjs"], { cwd: root, env: { ...process.env, PORT: String(sitePort), ACCOUNT: "", DEV_DATA: devData }, stdio: "ignore" });
const profile = await mkdtemp(join(tmpdir(), "bazi-page-"));
const dbgPort = 9800 + Math.floor(Math.random() * 500);
let browser = null;
const finish = async (code) => {
  try { browser?.kill(); } catch {}
  try { server.kill(); } catch {}
  await sleep(400);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  await rm(devData, { recursive: true, force: true }).catch(() => {});
  process.exit(code);
};
setTimeout(() => { console.log("失败  页面检查超时"); finish(1); }, 80000).unref();
process.stdout.on("error", () => {});
process.on("exit", () => { try { browser?.kill(); } catch {} try { server.kill(); } catch {} });
process.on("uncaughtException", (e) => { console.log("失败  页面检查出错：" + e.message); finish(1); });

const base = `http://127.0.0.1:${sitePort}`;
let up = false;
for (let i = 0; i < 100 && !up; i++) { try { up = (await fetch(base + "/bazi/")).ok; } catch { await sleep(200); } }
if (!up) { console.log("失败  页面检查：本机服务器没有启动"); await finish(1); }

browser = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
let targets = null;
for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json(); } catch { await sleep(200); } }
const target = targets?.find((t) => t.type === "page");
if (!target) { console.log("失败  页面检查：浏览器没能启动"); await finish(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result); pending.delete(d.id); return; }
  if (d.method === "Runtime.exceptionThrown") {
    const e = d.params.exceptionDetails;
    errors.push(`脚本报错：${e.exception?.description?.split("\n")[0] || e.text}`);
  }
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") {
    errors.push(`控制台错误：${d.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200)}`);
  }
};
const send = (method, params = {}) => new Promise((r) => { const n = ++seq; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
const waitUntil = async (expr, timeout = 8000) => {
  for (let t = 0; t < timeout; t += 150) { if (await run(expr)) return true; await sleep(150); }
  return false;
};

await send("Page.enable");
await send("Runtime.enable");

let failed = 0;
const ok = (name, cond, detail = "") => { console.log(`${cond ? "通过" : "失败"}  ${name}${!cond && detail ? "：" + detail : ""}`); if (!cond) failed++; };
const noErrors = (when) => { ok(`${when}没有脚本报错`, errors.length === 0, errors.join("；")); errors.length = 0; };

const UNNAMED_VISIBLE_CONTROLS = `[...document.querySelectorAll("button, a[href], [role=button], [role=tab]")]
  .filter((b) => b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !b.closest("[aria-hidden=true]"))
  .filter((b) => !(b.getAttribute("aria-label") || b.textContent.trim() || b.title || b.getAttribute("aria-labelledby")))
  .map((b) => b.outerHTML.slice(0, 80))`;
const INDICATOR_UNDER_SELECTED = (wrap, on, mark) => `(() => { const w = document.querySelector(${JSON.stringify(wrap)}); const a = w?.querySelector(${JSON.stringify(mark)})?.getBoundingClientRect(), b = w?.querySelector(${JSON.stringify(on)})?.getBoundingClientRect();
  return !!(a && b && b.width > 0 && Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 2); })()`;
const text = (sel) => `(document.querySelector(${JSON.stringify(sel)})?.textContent || "")`;
const WORD_COUNT_LABELS = `[...document.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") || b.textContent.trim()).filter((t) => /\\d+ 字/.test(t)).sort().join("|")`;
const tabByName = (name) => `[...document.querySelectorAll("[role=tab]")].find((t) => t.textContent.trim() === ${JSON.stringify(name)})`;

for (const [label, metrics] of [
  ["手机", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }],
  ["电脑", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }],
]) {
  await send("Emulation.setDeviceMetricsOverride", metrics);

  await send("Page.navigate", { url: base + "/bazi/" });
  await waitUntil(`document.readyState === "complete"`);
  await run(`localStorage.clear(), true`);
  await send("Page.reload", { ignoreCache: true });
  const intro = await waitUntil(`document.body.innerText.includes("出生信息") && [...document.querySelectorAll("button")].some((b) => b.textContent.includes("排出我的命盘"))`);
  ok(`${label}：新访客看到出生信息和“排出我的命盘”`, intro, (await run(`document.body.innerText.slice(0, 120)`)) || "");
  noErrors(`${label}：新访客页面`);

  await run(`localStorage.setItem("bazi-mine-v1", ${JSON.stringify(JSON.stringify(SAVED_CHART))}), true`);
  await send("Page.reload", { ignoreCache: true });
  const report = await waitUntil(`document.querySelectorAll("[role=tab]").length >= 5 && ${text("#cover")}.length > 0`, 12000);
  ok(`${label}：有存好的命盘时直接打开结果页`, report);
  const cover = await run(text("#cover"));
  ok(`${label}：四柱都在（甲戌、丙子、壬辰、丙午）`, PILLARS.every((c) => cover.includes(c)), cover.slice(0, 80));
  const h2 = await run(`[...document.querySelectorAll("h2")].map((h) => h.textContent.trim()).join("、")`);
  ok(`${label}：五行、十神、大运几节都在`, ["五行", "十神", "大运"].every((w) => h2.includes(w)), h2);
  const tabs = await run(`[...document.querySelectorAll("[role=tab]")].map((t) => t.textContent.trim())`);
  ok(`${label}：五个标签页按顺序排`, JSON.stringify(tabs.filter((t) => TABS.includes(t))) === JSON.stringify(TABS), tabs.join("、"));
  noErrors(`${label}：结果页`);

  if (label === "手机") {
    const btn = (t) => `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(t)} && b.checkVisibility())`;
    await run(`(${btn("改一下")})?.click(), true`);
    const formOpen = await waitUntil(`!!(${btn("排出我的命盘")})`);
    ok(`${label}：点“改一下”出来出生信息`, formOpen);
    await run(`(${btn("男")})?.click(), true`);
    await sleep(200);
    await run(`(${btn("不知道")})?.click(), true`);
    await sleep(200);
    await run(`(${btn("排出我的命盘")})?.click(), true`);
    const redone = await waitUntil(`(document.querySelector(".birth-line")?.innerText || "").includes("男") && document.querySelector(".birth-line").innerText.includes("时间不详")`);
    ok(`${label}：改成男、时间不知道，再排一次结果跟着变`, redone, await run(`document.querySelector(".birth-line")?.innerText || ""`));
    noErrors(`${label}：改出生信息`);
    await run(`localStorage.setItem("bazi-mine-v1", ${JSON.stringify(JSON.stringify(SAVED_CHART))}), true`);
    await send("Page.reload", { ignoreCache: true });
    await waitUntil(`document.querySelectorAll("[role=tab]").length >= 5`, 12000);
  }

  for (const name of TABS) {
    await run(`(${tabByName(name)})?.click(), true`);
    const body = name === "合盘" ? `document.querySelector("main").innerText.includes("你们是什么关系")` : `document.querySelector("main").innerText.length > 200`;
    const shown = await waitUntil(`(${tabByName(name)})?.getAttribute("aria-selected") === "true" && ${body}`);
    ok(`${label}：“${name}”能打开`, shown);
    const birthShown = await run(`[...document.querySelectorAll("aside[aria-label=出生信息]")].some((a) => a.checkVisibility())`);
    ok(name === TABS[0] ? `${label}：“${name}”上方有出生信息` : `${label}：“${name}”不出现出生信息和“改一下”`, birthShown === (name === TABS[0]));
  }
  ok(`${label}：页面标签下面的线对准选中的那一格`, await waitUntil(INDICATOR_UNDER_SELECTED("[role=tablist]", "[aria-selected=true]", ".pt-ink"), 3000));
  noErrors(`${label}：切换标签页`);

  await run(`(${tabByName("完整命盘")})?.click(), true`);
  const pick = (strip) => `(() => { const b = [...document.querySelectorAll('#luck [aria-label=${strip}] .lk-cell')].find((x) => !x.classList.contains("now")); b?.click(); return b?.querySelector(".lk-sub")?.textContent || ""; })()`;
  await waitUntil(`document.querySelectorAll("#luck .lk-cell").length > 0`);
  const pickedYear = await run(pick("流年"));
  const yearRead = await waitUntil(`[...document.querySelectorAll("#luck .lk-read .gz-title")].some((h) => h.textContent.startsWith(${JSON.stringify(pickedYear)} + " 年"))`, 3000);
  ok(`${label}：大运流年点 ${pickedYear} 年，下面出这一年的解析`, yearRead);
  const pickedTerm = await run(pick("流月"));
  const monthRead = await waitUntil(`[...document.querySelectorAll("#luck .lk-read .gz-title")].some((h) => h.textContent.startsWith(${JSON.stringify(pickedTerm)} + "月"))`, 3000);
  ok(`${label}：大运流年点${pickedTerm}那个月，下面出这个月的解析`, monthRead);
  noErrors(`${label}：大运流年`);
  await run(`(${tabByName("八字测算")})?.click(), true`);
  await sleep(300);

  await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "定价")?.click(), true`);
  const dialog = await waitUntil(`[...document.querySelectorAll("dialog[open], [role=dialog]")].some((d) => d.checkVisibility() && d.innerText.includes("完整命盘") && d.innerText.includes("确认"))`);
  ok(`${label}：定价弹窗能打开，列出完整命盘，有确认按钮`, dialog);
  const barGap = await run(`(() => { try { const d = document.querySelector("dialog[open]"); d.scrollTop = d.scrollHeight; const b = d.querySelector(".bu-bar"); return b ? Math.abs(d.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom) : "没有底栏"; } catch (e) { return e.message; } })()`);
  ok(`${label}：定价弹窗的底栏贴到弹窗底边，滚动的档位不从底栏下面露出来`, typeof barGap === "number" && barGap < 1, `差 ${barGap}px`);
  ok(`${label}：定价弹窗读得出名字“定价和付款”`, await run(`document.querySelector("dialog[open]")?.getAttribute("aria-label") === "定价和付款"`));
  ok(`${label}：定价弹窗里“会员 / 单次”的滑块对准选中的那一格`, await waitUntil(INDICATOR_UNDER_SELECTED(".buy-dlg [role=radiogroup]", "[aria-checked=true]", ".sg-thumb"), 3000));
  const unnamedInDialog = await run(UNNAMED_VISIBLE_CONTROLS);
  ok(`${label}：定价弹窗里的按钮都有名字`, unnamedInDialog.length === 0, unnamedInDialog.join(" "));
  await run(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })), document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })), true`);
  ok(`${label}：按 Esc 关掉定价弹窗`, await waitUntil(`!document.querySelector("dialog.acct-modal[open]")`, 3000));
  noErrors(`${label}：定价弹窗`);

  await run(`(() => { const t = [...document.querySelectorAll("button.term")].find((b) => b.checkVisibility()); t?.scrollIntoView({ block: "center" }); t?.click(); return true; })()`);
  const pop = await waitUntil(`(document.querySelector(".term-popover")?.innerText || "").length > 4`, 3000);
  ok(`${label}：点术语出来解释`, pop);
  await run(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })), true`);
  ok(`${label}：按 Esc 收起解释`, await waitUntil(`!document.querySelector(".term-popover")`, 2000));
  noErrors(`${label}：术语解释`);

  const unnamed = await run(UNNAMED_VISIBLE_CONTROLS);
  ok(`${label}：看得见的按钮、链接、标签页都有名字`, unnamed.length === 0, unnamed.join(" "));

  if (label === "电脑") {
    const kept = await waitUntil(`Object.keys(JSON.parse(localStorage.getItem("bazi-read-v1") || "{}")).some((k) => k.startsWith("themes "))`);
    ok(`${label}：取到的正文存进本机`, kept, await run(`localStorage.getItem("bazi-read-v1")?.slice(0, 80) || "没有存"`));
    await send("Page.reload", { ignoreCache: true });
    await waitUntil(`document.querySelectorAll("[role=tab]").length >= 5 && ${WORD_COUNT_LABELS}.length > 0`, 12000);
    await sleep(1500);
    const before = await run(WORD_COUNT_LABELS);
    await send("Network.enable");
    await send("Network.setBlockedURLs", { urls: ["*/api/content/*"] });
    await send("Page.reload", { ignoreCache: true });
    await waitUntil(`document.querySelectorAll("[role=tab]").length >= 5`, 12000);
    const same = await waitUntil(`${WORD_COUNT_LABELS} === ${JSON.stringify(before)}`, 6000);
    ok(`${label}：正文接口连不上时，存过的正文照样显示`, before.length > 0 && same, `之前“${before}”，之后“${await run(WORD_COUNT_LABELS)}”`);
    await send("Network.setBlockedURLs", { urls: [] });
    noErrors(`${label}：正文接口连不上`);
  }
}

await finish(failed ? 1 : 0);
