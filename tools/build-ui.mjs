import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { THEME_BOOT_OLD_INLINE } from "../web/shared/lib/theme.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const designCss = () => readFileSync(join(root, "assets/sheji.css"), "utf8").replace(/\r/g, "");

const STYLE = { start: "/* 样式打包：开始（由 tools/build-ui.mjs 生成，不要手改；样式在 src/{page}/styles/ 里改） */", end: "/* 样式打包：结束 */", dir: "styles", ext: ".css" };
const SCRIPT = { start: "// 脚本打包：开始（由 tools/build-ui.mjs 生成，不要手改；脚本在 src/{page}/ui/ 里改）", end: "// 脚本打包：结束", dir: "ui", ext: ".js" };
const DESIGN = { start: "/* 设计：开始（由 tools/build-ui.mjs 从 assets/sheji.css 拼入，不要手改） */", end: "/* 设计：结束 */" };
const EXTRA = ["404.html", "legal.html"];
const TANHUANG = { start: "// 动效底座：开始（由 tools/build-ui.mjs 从 assets/tanhuang.js 拼入，不要手改）", end: "// 动效底座：结束" };
export const TANHUANG_PAGES = ["index.html", "shufang.html", "yiyang.html", "404.html"];
const tanhuangJs = () => readFileSync(join(root, "assets/tanhuang.js"), "utf8").replace(/\r/g, "");
const fillTanhuang = (file, text) => {
  const a = text.indexOf(TANHUANG.start), b = text.indexOf(TANHUANG.end);
  if (a < 0 || b < a) throw new Error(`${file} 里找不到动效底座标记`);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return text.slice(0, a + TANHUANG.start.length) + eol + tanhuangJs().replace(/\n/g, eol) + text.slice(b);
};
const SHARED_CSS = { start: "/* 公用样式打包：开始（由 tools/build-ui.mjs 从 assets/ 拼入，不要手改；在 assets/ 里改） */", end: "/* 公用样式打包：结束 */" };
export const SHARED_CSS_PAGES = {
  "index.html": ["liuzhuan.css", "gundong.css", "moyi.css", "zhanghao.css", "lianxi.css", "hezuo.css"],
  "shufang.html": ["liuzhuan.css", "gundong.css", "moyi.css", "zhanghao.css", "lianxi.css"],
  "yiyang.html": ["liuzhuan.css", "gundong.css", "moyi.css", "zhanghao.css", "lianxi.css"],
  "404.html": ["liuzhuan.css", "gundong.css"],
};
const fillSharedCss = (file, text) => {
  const a = text.indexOf(SHARED_CSS.start), b = text.indexOf(SHARED_CSS.end);
  if (a < 0 || b < a) throw new Error(`${file} 里找不到公用样式标记`);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const css = SHARED_CSS_PAGES[file].map((f) => readFileSync(join(root, "assets", f), "utf8").replace(/\r/g, "").replace(/\n*$/, "\n")).join("");
  return text.slice(0, a + SHARED_CSS.start.length) + eol + css.replace(/\n/g, eol) + text.slice(b);
};
const SHARED_JS = { start: "// 数据打包：开始（由 tools/build-ui.mjs 从 assets/ 拼入，不要手改；在 assets/ 里改）", end: "// 数据打包：结束" };
export const SHARED_JS_PAGES = {
  "index.html": ["jieqi-data.js", "jieqi.js", "yiyang-data.js", "yibu.js"],
  "yiyang.html": ["jieqi-data.js", "jieqi.js", "yiyang-data.js", "yibu.js"],
  "shufang.html": ["yibu.js"],
};
const fillSharedJs = (file, text) => {
  const a = text.indexOf(SHARED_JS.start), b = text.indexOf(SHARED_JS.end);
  if (a < 0 || b < a) throw new Error(`${file} 里找不到数据打包标记`);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const js = SHARED_JS_PAGES[file].map((f) => readFileSync(join(root, "assets", f), "utf8").replace(/\r/g, "").replace(/<\/script/gi, "<\\/script").replace(/\n*$/, "\n")).join("");
  return text.slice(0, a + SHARED_JS.start.length) + eol + js.replace(/\n/g, eol) + text.slice(b);
};
const SHUFANG_DATA = /(<script type="application\/json" id="shufang-data">)[\s\S]*?(<\/script>)/;
const fillShufangData = (text) => {
  if (!SHUFANG_DATA.test(text)) throw new Error("shufang.html 里找不到 shufang-data");
  const json = JSON.stringify(JSON.parse(readFileSync(join(root, "assets/shufang.json"), "utf8"))).replace(/<\//g, "<\\/");
  return text.replace(SHUFANG_DATA, (_, open, close) => open + json + close);
};
const THEME_PAGES = new Set(["index.html", "shufang.html", "yiyang.html", "404.html", "legal.html"]);
const THEME_BOOT = /<script>(?:try\{var t=localStorage\.getItem\("tm-theme"\)[\s\S]*?|\(function\(\)\{\nfunction sunDeclination[\s\S]*?)<\/script>/;
const syncThemeBoot = (file, text) => {
  if (!THEME_BOOT.test(text)) throw new Error(`${file} 里找不到页头的主题脚本`);
  return text.replace(THEME_BOOT, () => `<script>${THEME_BOOT_OLD_INLINE}</script>`);
};

export const PAGES = {
  "yiyang.html": [STYLE, SCRIPT],
  "shufang.html": [STYLE, SCRIPT],
  "index.html": [STYLE, SCRIPT],
};

const read = (page, { dir, ext }) => {
  const d = join(root, "src", page.replace(".html", ""), dir);
  const inNumberedOrder = readdirSync(d).filter((f) => f.endsWith(ext)).sort();
  const body = inNumberedOrder.map((f) => readFileSync(join(d, f), "utf8")).join("");
  return ext === ".css" ? designCss() + "\n" + body : body;
};

const DENGXIA_RULE = /^\.dengxia \{[^}]*\}\n/m;
const lightAndDarkPapers = () => [...designCss().replace(DENGXIA_RULE, "").matchAll(/--paper:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1]);

const syncThemeColor = (text) => {
  const papers = lightAndDarkPapers();
  const light = papers[0], dark = papers[1];
  if (!light || !dark) return text;
  return text
    .replace(/(name="theme-color" content=")#[0-9A-Fa-f]{6}(" media="\(prefers-color-scheme: light\)")/g, `$1${light}$2`)
    .replace(/(name="theme-color" content=")#[0-9A-Fa-f]{6}(" media="\(prefers-color-scheme: dark\)")/g, `$1${dark}$2`);
};

const fillDesign = (file, text) => {
  const a = text.indexOf(DESIGN.start), b = text.indexOf(DESIGN.end);
  if (a < 0 || b < a) throw new Error(`${file} 里找不到设计标记`);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return text.slice(0, a + DESIGN.start.length) + eol + designCss().replace(/\n/g, eol) + eol + text.slice(b);
};

export function buildUi({ check = false } = {}) {
  const changed = [];
  for (const [page, parts] of Object.entries(PAGES)) {
    const file = join(root, page);
    const old = readFileSync(file, "utf8");
    const eol = old.includes("\r\n") ? "\r\n" : "\n";
    let out = old;
    for (const part of parts) {
      const name = page.replace(".html", "");
      const start = part.start.replace("{page}", name), end = part.end;
      const a = out.indexOf(start), b = out.indexOf(end);
      if (a < 0 || b < a) throw new Error(`${page} 里找不到标记：${start.slice(0, 24)}…`);
      out = out.slice(0, a + start.length) + eol + read(page, part) + out.slice(b);
    }
    if (THEME_PAGES.has(page)) out = syncThemeBoot(page, syncThemeColor(out));
    if (TANHUANG_PAGES.includes(page)) out = fillTanhuang(page, out);
    if (SHARED_CSS_PAGES[page]) out = fillSharedCss(page, out);
    if (SHARED_JS_PAGES[page]) out = fillSharedJs(page, out);
    if (page === "shufang.html") out = fillShufangData(out);
    if (out !== old) { changed.push(page); if (!check) writeFileSync(file, out); }
  }
  for (const page of EXTRA) {
    const file = join(root, page);
    const old = readFileSync(file, "utf8");
    let out = fillDesign(page, old);
    if (THEME_PAGES.has(page)) out = syncThemeBoot(page, syncThemeColor(out));
    if (TANHUANG_PAGES.includes(page)) out = fillTanhuang(page, out);
    if (SHARED_CSS_PAGES[page]) out = fillSharedCss(page, out);
    if (out !== old) { changed.push(page); if (!check) writeFileSync(file, out); }
  }
  const bazi = spawnSync(process.execPath, ["tools/build-ui.mjs", ...(check ? ["--check"] : [])], { cwd: join(root, "bazi"), encoding: "utf8" });
  if (bazi.status !== 0) {
    if (!check) throw new Error(bazi.stderr || bazi.stdout || "八字站没有拼好");
    changed.push("八字站");
  }
  return { changed };
}

const USAGE = `用法：
  node tools/build-ui.mjs           拼好并写回页面
  node tools/build-ui.mjs --check   只检查页面是不是最新（不是就退出码 1），测试里用`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== "--check")) { console.error(USAGE); process.exit(2); }
  const check = args.includes("--check");
  const { changed } = buildUi({ check });
  if (check) {
    console.log(changed.length ? `不是最新的：${changed.join("、")}。src/ 里改过东西，请运行 node tools/build-ui.mjs` : "页面都是最新的");
    process.exit(changed.length ? 1 : 0);
  }
  console.log(changed.length ? `已更新：${changed.join("、")}` : "页面已是最新");
}
