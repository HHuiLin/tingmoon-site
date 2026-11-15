// 把 src/ 里拆开的样式和界面脚本拼回 try.html（各在一对标记之间）。try.html 是生成的：样式改 src/styles/，界面脚本改 src/ui/。
// 为什么不让浏览器分开加载：文件名不带版本号的脚本、样式会被浏览器缓存，新页面配旧文件会出事（2026-10-28 出过一次）。
// 拼进同一个页面，发布出去仍是一个整文件，缓存规则不变。
// 用法：
//   node tools/build-ui.mjs           拼好并写回 try.html
//   node tools/build-ui.mjs --check   只检查 try.html 是不是最新（不是就退出码 1），测试里用

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const designCss = () => readFileSync(join(root, "../assets/sheji.css"), "utf8").replace(/\r/g, "");
const DESIGN = { start: "/* 设计：开始（由 tools/build-ui.mjs 从 assets/sheji.css 拼入，不要手改） */", end: "/* 设计：结束 */" };
const EXTRA = ["legal.html", "admin.html", "ci.html"];
// 词典页 ci.html 的词条从 engine/terms.js 写进去，是静态的：不开脚本、搜索引擎和代理也读得到。一个词一个锚点（/ci#日主）
const { TERMS } = await import("../engine/terms.js");
const TERM_MARK = { start: "<!-- 词条：开始（由 tools/build-ui.mjs 从 engine/terms.js 生成，不要手改） -->", end: "<!-- 词条：结束 -->" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const termList = () => Object.entries(TERMS).map(([k, v]) => `<dt id="${esc(k)}">${esc(k)}</dt><dd>${esc(v)}</dd>`).join("\n");

// 每一段：标记开始、标记结束、来源目录。要再拆别的部分，就在这里加一项
const PARTS = [
  { start: "/* 样式打包：开始（由 tools/build-ui.mjs 生成，不要手改；样式在 src/styles/ 里改） */", end: "/* 样式打包：结束 */", dir: "src/styles", ext: ".css" },
  { start: "// 界面脚本打包：开始（由 tools/build-ui.mjs 生成，不要手改；界面脚本在 src/ui/ 里改）", end: "// 界面脚本打包：结束", dir: "src/ui", ext: ".js" },
];

// 按文件名顺序拼：样式的先后会影响谁盖过谁，脚本里后面的会用到前面的，所以文件名前面的数字就是顺序
const read = ({ dir, ext }) => {
  const body = readdirSync(join(root, dir)).filter((f) => f.endsWith(ext)).sort()
    .map((f) => readFileSync(join(root, dir, f), "utf8")).join("");
  return ext === ".css" ? designCss() + "\n" + body : body;
};

// extras：是否连词典页等一起拼。本机服务器每次打开 try.html 只拼 try.html（extras: false）：
// 服务器启动时就把 engine/terms.js 读进了内存，之后改了词条它再去写 ci.html，会把新词条写回旧的，测试就报“不是最新的”
export function buildUi({ check = false, extras = true } = {}) {
  const file = join(root, "try.html");
  const old = readFileSync(file, "utf8");
  let out = old;
  for (const part of PARTS) {
    const a = out.indexOf(part.start), b = out.indexOf(part.end);
    if (a < 0 || b < a) throw new Error(`try.html 里找不到标记：${part.start.slice(0, 20)}…`);
    out = out.slice(0, a + part.start.length) + "\n" + read(part) + out.slice(b);
  }
  let changed = out !== old;
  if (changed && !check) writeFileSync(file, out);
  for (const page of extras ? EXTRA : []) {
    const extra = join(root, page);
    const prev = readFileSync(extra, "utf8");
    const a = prev.indexOf(DESIGN.start), b = prev.indexOf(DESIGN.end);
    if (a < 0 || b < a) throw new Error(`${page} 里找不到设计标记`);
    let next = prev.slice(0, a + DESIGN.start.length) + "\n" + designCss() + "\n" + prev.slice(b);
    if (page === "ci.html") {
      const c = next.indexOf(TERM_MARK.start), d = next.indexOf(TERM_MARK.end);
      if (c < 0 || d < c) throw new Error("ci.html 里找不到词条标记");
      next = next.slice(0, c + TERM_MARK.start.length) + "\n" + termList() + "\n" + next.slice(d);
    }
    if (next !== prev) {
      changed = true;
      if (!check) writeFileSync(extra, next);
    }
  }
  return { changed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const { changed } = buildUi({ check });
  if (check) {
    console.log(changed ? "不是最新的：src/ 或 assets/sheji.css 改过，请运行 node tools/build-ui.mjs" : "try.html 是最新的");
    process.exit(changed ? 1 : 0);
  }
  console.log(changed ? "已更新 try.html" : "try.html 已是最新");
}
