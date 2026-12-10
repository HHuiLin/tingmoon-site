import http from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

if (flag("--help")) {
  console.log(`用法：node tools/shot-dial.mjs [--scene gl|static] [--out 文件夹] [--compare 文件夹] [--only 名字片段] [--dpr 桌面像素比] [--no-build] [--perf] [--cpu 倍数]
  默认按 2026-12-07 这一天，子 00:00、卯 06:00、午 12:00、酉 18:00、日落后 20 分钟，各在天色、浅色、深色三档和 1440、390 两种宽度下截首屏，共 30 张，
  存到 tools/shots/dial/<scene>/。gl 时还查墨字坐标和标题对比度。--compare 和另一套截图逐张比较，平均差别超过 1.5% 的列出来，退出码 1。
  --perf 不截图，打印两种宽度下水面的读数、40 帧测速和 3 秒内的帧数；--cpu N 在 390 宽把 CPU 降到 1/N，打印每秒的像素比和最后是否退回静态版。`);
  process.exit(0);
}

const SCENE = option("--scene", "gl");
const OUT = resolve(root, option("--out", `tools/shots/dial/${SCENE}`));
const COMPARE = args.includes("--compare") ? resolve(root, option("--compare", "")) : null;
const ONLY = option("--only", "");
const DATE = option("--date", "2026-12-07");
const CPU = Number(option("--cpu", "1"));
const PERF = flag("--perf") || CPU > 1;
const TIMES = ["0000", "0600", "1200", "1800", "dusk"];
const THEMES = ["sky", "light", "dark"];
const VIEWPORTS = [
  { width: 1440, height: 900, scale: Number(option("--dpr", "1")), mobile: false },
  { width: 390, height: 844, scale: 2, mobile: true },
];

const CANDIDATES = [
  process.env.BROWSER,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const exe = CANDIDATES.find((p) => existsSync(p));
if (!exe) {
  console.error("电脑上没找到 Chrome 或 Edge，可以用 BROWSER=浏览器路径 指定");
  process.exit(2);
}

if (!flag("--no-build")) {
  execFileSync(process.execPath, [resolve(root, "tools/build-main.mjs"), "--dev"], { cwd: root, stdio: "inherit" });
}

const siteDir = resolve(root, "dist-dev");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const file = join(siteDir, p);
  if (!file.startsWith(siteDir) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end("no");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const sitePort = server.address().port;

const profile = await mkdtemp(join(tmpdir(), "shot-dial-"));
const dbgPort = 9800 + Math.floor(Math.random() * 400);
const chrome = spawn(exe, [
  "--headless=new",
  "--no-first-run",
  "--no-default-browser-check",
  "--hide-scrollbars",
  "--ignore-gpu-blocklist",
  "--enable-gpu-rasterization",
  "--force-color-profile=srgb",
  `--remote-debugging-port=${dbgPort}`,
  `--user-data-dir=${profile}`,
  "--window-size=1440,900",
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const finish = async (code) => {
  try {
    chrome.kill();
  } catch {}
  server.close();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exit(code);
};
setTimeout(() => {
  console.error("超时：浏览器没有按时给出截图");
  finish(1);
}, 600000).unref();

let targets = null;
for (let i = 0; i < 60 && !targets; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
  } catch {
    await sleep(200);
  }
}
const pageTarget = targets?.find((t) => t.type === "page");
if (!pageTarget) {
  console.error("浏览器没能启动");
  await finish(1);
}
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});
let seq = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) {
    pending.get(d.id)(d);
    pending.delete(d.id);
  }
};
const send = (method, params = {}) =>
  new Promise((r) => {
    const n = ++seq;
    pending.set(n, r);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const evaluate = async (expression) => {
  const d = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  return d.result?.result?.value;
};

await send("Page.enable");
await send("Runtime.enable");

const setViewport = (vp) => send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: vp.scale, mobile: vp.mobile });
const clearWaterOff = () => evaluate(`(() => { try { sessionStorage.removeItem("water-off"); } catch {} })()`);
const waitFor = async (expression, ms) => {
  for (let t = 0; t < ms; t += 150) {
    if (await evaluate(expression)) return true;
    await sleep(150);
  }
  return false;
};

if (PERF) {
  for (const vp of VIEWPORTS) {
    const throttle = vp.mobile && CPU > 1;
    const name = throttle ? `${vp.width} 宽，CPU 1/${CPU}` : `${vp.width} 宽`;
    await setViewport(vp);
    await clearWaterOff();
    if (throttle) await send("Emulation.setCPUThrottlingRate", { rate: CPU });
    await send("Page.navigate", { url: `http://127.0.0.1:${sitePort}/?date=${DATE}&shike=1000&theme=sky` });
    if (throttle) {
      const ratios = [];
      for (let i = 0; i < 12; i++) {
        await sleep(1000);
        ratios.push(await evaluate(`window.__water?.info()?.ratio ?? "静态"`));
      }
      console.log(`${name} 每秒像素比：${ratios.join(" ")}`);
    } else {
      await sleep(8000);
    }
    const info = (await evaluate(`window.__water?.info() ?? null`)) ?? null;
    const f0 = info?.frames ?? 0;
    await sleep(3000);
    const f1 = (await evaluate(`window.__water?.info()?.frames ?? 0`)) ?? 0;
    const bench = (await evaluate(`window.__water?.bench?.(40) ?? null`)) ?? null;
    const end = await evaluate(`({ water: document.querySelector(".water-hero")?.dataset.water, off: sessionStorage.getItem("water-off") })`);
    console.log(`${name}：读数 ${JSON.stringify(info)}，测速 ${JSON.stringify(bench)}，3 秒 ${f1 - f0} 帧，水面 ${end?.water}，water-off=${end?.off}`);
    if (throttle) await send("Emulation.setCPUThrottlingRate", { rate: 1 });
  }
  await finish(0);
}

const cases = [];
for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    for (const time of TIMES) {
      const name = `${theme}-${vp.width}-${time}`;
      if (!ONLY || name.includes(ONLY)) cases.push({ name, theme, vp, time });
    }
  }
}

const IMAGE_TOOLS = `
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const read = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
`;

const lum = ([r, g, b]) => {
  const ch = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

mkdirSync(OUT, { recursive: true });
const problems = [];
const report = [];

for (const c of cases) {
  await setViewport(c.vp);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await clearWaterOff();
  await send("Page.navigate", { url: `http://127.0.0.1:${sitePort}/?date=${DATE}&shike=${c.time}&theme=${c.theme}&scene=${SCENE}` });
  const ready = await waitFor(
    `(() => { const h = document.querySelector(".water-hero"); return !!h && !!document.querySelector(".water-ink") && document.fonts.check('10px "LTY Ink"') && (${JSON.stringify(SCENE)} !== "gl" || h.dataset.water === "gl"); })()`,
    18000
  );
  if (!ready) {
    const state = await evaluate(`({ water: document.querySelector(".water-hero")?.dataset.water, ink: !!document.querySelector(".water-ink") })`);
    problems.push(`${c.name}：没有准备好（${JSON.stringify(state)}）`);
    continue;
  }
  await sleep(1000);
  const geo = await evaluate(`(() => {
    const hero = document.querySelector(".hero-act").getBoundingClientRect();
    const ink = document.querySelector(".water-ink").getBoundingClientRect();
    const title = document.querySelector(".hero-title");
    const t = title.getBoundingClientRect();
    return {
      hero: { x: hero.left + scrollX, y: hero.top + scrollY, w: hero.width, h: hero.height },
      ink: { x: ink.left - hero.left, y: ink.top - hero.top, size: ink.width },
      title: { x: t.left - hero.left, y: t.top - hero.top, w: t.width },
      color: getComputedStyle(title).color,
      coords: window.__water?.coords?.() ?? null,
    };
  })()`);
  const shot = await send("Page.captureScreenshot", {
    format: "png",
    clip: { x: geo.hero.x, y: geo.hero.y, width: geo.hero.w, height: geo.hero.h, scale: 1 },
    captureBeyondViewport: false,
  });
  const file = join(OUT, `${c.name}.png`);
  writeFileSync(file, Buffer.from(shot.result.data, "base64"));

  if (SCENE === "gl") {
    const g = geo.coords?.glyph;
    const off = g ? Math.max(Math.abs(g.x - geo.ink.x), Math.abs(g.y - geo.ink.y), Math.abs(g.size - geo.ink.size)) : Infinity;
    if (off > 1) problems.push(`${c.name}：水面墨字和页面墨字差 ${g ? off.toFixed(2) : "（没有读到坐标）"} px`);
    const k = c.vp.scale;
    const strip = await evaluate(`(async () => {
      ${IMAGE_TOOLS}
      const img = await load("data:image/png;base64,${shot.result.data}");
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(${Math.round(geo.title.x * k)}, ${Math.max(0, Math.round((geo.title.y - 14) * k))}, ${Math.max(1, Math.round(geo.title.w * k))}, ${6 * k}).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
      const n = d.length / 4;
      return sum.map((v) => v / n);
    })()`);
    const ink = (geo.color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const ratio = contrast(strip, ink);
    report.push(`${c.name}：标题对比度 ${ratio.toFixed(2)}`);
    if (ratio < 3) problems.push(`${c.name}：标题和上方水面对比度 ${ratio.toFixed(2)}，低于 3`);
  }

  if (COMPARE) {
    const baseFile = join(COMPARE, `${c.name}.png`);
    if (!existsSync(baseFile)) {
      problems.push(`${c.name}：对比文件夹里没有这张`);
      continue;
    }
    const a = readFileSync(file).toString("base64");
    const b = readFileSync(baseFile).toString("base64");
    const diff = await evaluate(`(async () => {
      ${IMAGE_TOOLS}
      const [x, y] = await Promise.all([load("data:image/png;base64,${a}"), load("data:image/png;base64,${b}")]);
      if (x.width !== y.width || x.height !== y.height) return -1;
      const p = read(x), q = read(y);
      let sum = 0;
      for (let i = 0; i < p.length; i += 4) sum += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
      return sum / (p.length / 4) / (3 * 255);
    })()`);
    report.push(`${c.name}：${diff < 0 ? "尺寸不同" : `平均差别 ${(diff * 100).toFixed(2)}%`}`);
    if (diff < 0 || diff > 0.015) problems.push(`${c.name}：和对比截图差别 ${diff < 0 ? "尺寸不同" : `${(diff * 100).toFixed(2)}%`}`);
  }
  console.log(`截好  ${c.name}`);
}

if (report.length) console.log(report.join("\n"));
if (problems.length) {
  console.error(`有 ${problems.length} 处不对：\n  ${problems.join("\n  ")}`);
  await finish(1);
}
console.log(`${cases.length} 张截图存在 ${OUT.startsWith(root) ? OUT.slice(root.length) : OUT}`);
await finish(0);
