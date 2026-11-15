// 把 src/ 里拆开的样式和脚本拼回页面（各在一对标记之间）。页面是生成的：样式改 src/<页>/styles/，脚本改 src/<页>/ui/。
// 为什么不让浏览器分开加载：文件名不带版本号的脚本、样式会被浏览器缓存，新页面配旧文件会让整页空白（2026-10-28 出过一次）。
// 拼进同一个页面，发布出去仍是一个整文件，缓存规则不变；make-fonts.py 读的也还是成品页面。
// 用法：
//   node tools/build-ui.mjs           拼好并写回页面
//   node tools/build-ui.mjs --check   只检查页面是不是最新（不是就退出码 1），测试里用
// 每个页面保留自己的换行符（首页、颐养是 CRLF，书房是 LF），拼出来才和拆之前逐字节一致。

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const designCss = () => readFileSync(join(root, "assets/sheji.css"), "utf8").replace(/\r/g, "");

const STYLE = { start: "/* 样式打包：开始（由 tools/build-ui.mjs 生成，不要手改；样式在 src/{page}/styles/ 里改） */", end: "/* 样式打包：结束 */", dir: "styles", ext: ".css" };
const SCRIPT = { start: "// 脚本打包：开始（由 tools/build-ui.mjs 生成，不要手改；脚本在 src/{page}/ui/ 里改）", end: "// 脚本打包：结束", dir: "ui", ext: ".js" };
const DESIGN = { start: "/* 设计：开始（由 tools/build-ui.mjs 从 assets/sheji.css 拼入，不要手改） */", end: "/* 设计：结束 */" };
const EXTRA = ["404.html", "legal.html"];
const THEME_PAGES = new Set(["index.html", "shufang.html", "yiyang.html", "404.html", "legal.html"]);

// 每个页面要拼哪几段。拆好一页，就把它加进来
export const PAGES = {
  "yiyang.html": [STYLE, SCRIPT],
  "shufang.html": [STYLE, SCRIPT],
  "index.html": [STYLE, SCRIPT],
};

const read = (page, { dir, ext }) => {
  const d = join(root, "src", page.replace(".html", ""), dir);
  // 按文件名顺序拼：样式的先后会影响谁盖过谁，脚本里后面的会用到前面的，所以文件名前面的数字就是顺序
  const body = readdirSync(d).filter((f) => f.endsWith(ext)).sort().map((f) => readFileSync(join(d, f), "utf8")).join("");
  return ext === ".css" ? designCss() + "\n" + body : body;
};

const syncThemeColor = (text) => {
  // 灯下那一行也写了 --paper，它不是浅色、深色的纸色，先去掉再数
  const papers = [...designCss().replace(/^\.dengxia \{[^}]*\}\n/m, "").matchAll(/--paper:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1]);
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
    if (THEME_PAGES.has(page)) out = syncThemeColor(out);
    if (out !== old) { changed.push(page); if (!check) writeFileSync(file, out); }
  }
  for (const page of EXTRA) {
    const file = join(root, page);
    const old = readFileSync(file, "utf8");
    let out = fillDesign(page, old);
    if (THEME_PAGES.has(page)) out = syncThemeColor(out);
    if (out !== old) { changed.push(page); if (!check) writeFileSync(file, out); }
  }
  const bazi = spawnSync(process.execPath, ["tools/build-ui.mjs", ...(check ? ["--check"] : [])], { cwd: join(root, "bazi"), encoding: "utf8" });
  if (bazi.status !== 0) {
    if (!check) throw new Error(bazi.stderr || bazi.stdout || "八字站没有拼好");
    changed.push("八字站");
  }
  return { changed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const { changed } = buildUi({ check });
  if (check) {
    console.log(changed.length ? `不是最新的：${changed.join("、")}。src/ 里改过东西，请运行 node tools/build-ui.mjs` : "页面都是最新的");
    process.exit(changed.length ? 1 : 0);
  }
  console.log(changed.length ? `已更新：${changed.join("、")}` : "页面已是最新");
}
