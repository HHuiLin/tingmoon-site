import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const designCss = () => readFileSync(join(root, "../assets/sheji.css"), "utf8").replace(/\r/g, "");
const shared = (file) => readFileSync(join(root, "../assets", file), "utf8").replace(/\r/g, "");
const SHARED_BEFORE = { ".css": ["liuzhuan.css", "zhanghao.css"], ".js": ["tanhuang.js", "liuzhuan.js"] };
const DESIGN = { start: "/* 设计：开始（由 tools/build-ui.mjs 从 assets/sheji.css 拼入，不要手改） */", end: "/* 设计：结束 */" };
const STATIC_PAGES = ["legal.html", "admin.html", "ci.html"];
const { TERMS } = await import("../engine/terms.js");
const TERM_MARK = { start: "<!-- 词条：开始（由 tools/build-ui.mjs 从 engine/terms.js 生成，不要手改） -->", end: "<!-- 词条：结束 -->" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const termList = () => Object.entries(TERMS).map(([k, v]) => `<dt id="${esc(k)}">${esc(k)}</dt><dd>${esc(v)}</dd>`).join("\n");

const PARTS = [
  { start: "/* 样式打包：开始（由 tools/build-ui.mjs 生成，不要手改；样式在 src/styles/ 里改） */", end: "/* 样式打包：结束 */", dir: "src/styles", ext: ".css" },
  { start: "// 界面脚本打包：开始（由 tools/build-ui.mjs 生成，不要手改；界面脚本在 src/ui/ 里改）", end: "// 界面脚本打包：结束", dir: "src/ui", ext: ".js" },
];

const concatInFilenameOrder = ({ dir, ext }) => {
  const body = readdirSync(join(root, dir)).filter((f) => f.endsWith(ext)).sort()
    .map((f) => readFileSync(join(root, dir, f), "utf8")).join("");
  const before = SHARED_BEFORE[ext].map(shared).join("\n");
  return ext === ".css" ? designCss() + "\n" + before + "\n" + body : before + "\n" + body;
};

export function buildUi({ check = false, withStaticPages = true } = {}) {
  const file = join(root, "try.html");
  const old = readFileSync(file, "utf8");
  let out = old;
  for (const part of PARTS) {
    const a = out.indexOf(part.start), b = out.indexOf(part.end);
    if (a < 0 || b < a) throw new Error(`try.html 里找不到标记：${part.start.slice(0, 20)}…`);
    out = out.slice(0, a + part.start.length) + "\n" + concatInFilenameOrder(part) + out.slice(b);
  }
  let changed = out !== old;
  if (changed && !check) writeFileSync(file, out);
  for (const page of withStaticPages ? STATIC_PAGES : []) {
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

const USAGE = `用法：
  node tools/build-ui.mjs           拼好并写回 try.html
  node tools/build-ui.mjs --check   只检查 try.html 是不是最新（不是就退出码 1）`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== "--check")) {
    console.error(USAGE);
    process.exit(2);
  }
  const check = args.includes("--check");
  const { changed } = buildUi({ check });
  if (check) {
    console.log(changed ? "不是最新的：src/ 或 assets/sheji.css 改过，请运行 node tools/build-ui.mjs" : "try.html 是最新的");
    process.exit(changed ? 1 : 0);
  }
  console.log(changed ? "已更新 try.html" : "try.html 已是最新");
}
