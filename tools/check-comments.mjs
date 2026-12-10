import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

const SKIP = [/^bazi\/(dist|vendor)\//, /^dist\//, /node_modules/, /^refs\//, /\.min\./, /tyme4ts/, /^\.claude\/skills\/[^/]+\/scripts\//, /^\.agents\//];

const KEEP = [
  /https?:\/\//,
  /^\s*(eslint|@ts-|prettier-ignore|global\s|@license|@preserve|#\s*source(Mapping)?URL)/,
  /License|Copyright/,
  /(打包|设计|词条|动效底座|宋体 \d+)：(开始|结束)/,
  /\bOFL\b/,
  /^\s*外部：/,
];

const REGEX_BEFORE = new Set([..."(,=:[!&|?{};+-*%<>~^"]);
const REGEX_WORDS = /(^|[^\w$])(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)\s*$/;

export function jsComments(code, base = 0) {
  const out = [];
  const braces = [];
  let i = 0;
  let last = "";
  const skipString = (q) => {
    for (i++; i < code.length && code[i] !== q; i++) if (code[i] === "\\") i++;
    i++;
  };
  const skipTemplate = () => {
    for (i++; i < code.length; i++) {
      if (code[i] === "\\") { i++; continue; }
      if (code[i] === "`") { i++; return; }
      if (code[i] === "$" && code[i + 1] === "{") { braces.push("tpl"); i += 2; return "code"; }
    }
  };
  while (i < code.length) {
    const c = code[i], n = code[i + 1];
    if (c === "/" && n === "/") {
      const end = code.indexOf("\n", i);
      const stop = end === -1 ? code.length : end;
      out.push({ text: code.slice(i + 2, stop), index: base + i });
      i = stop;
    } else if (c === "/" && n === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? code.length : end + 2;
      out.push({ text: code.slice(i + 2, stop - 2), index: base + i });
      i = stop;
    } else if (c === "'" || c === '"') {
      skipString(c); last = "a";
    } else if (c === "`") {
      skipTemplate(); last = "a";
    } else if (c === "/" && (REGEX_BEFORE.has(last) || last === "" || REGEX_WORDS.test(code.slice(Math.max(0, i - 12), i)))) {
      let cls = false;
      for (i++; i < code.length && code[i] !== "\n"; i++) {
        if (code[i] === "\\") { i++; continue; }
        if (code[i] === "[") cls = true;
        else if (code[i] === "]") cls = false;
        else if (code[i] === "/" && !cls) break;
      }
      i++; last = "a";
    } else if (c === "{") {
      braces.push("{"); last = c; i++;
    } else if (c === "}") {
      if (braces.pop() === "tpl") { i--; skipTemplate(); last = "a"; } else { last = c; i++; }
    } else {
      if (!/\s/.test(c)) last = c;
      i++;
    }
  }
  return out;
}

export function cssComments(css, base = 0) {
  return [...css.matchAll(/\/\*([\s\S]*?)\*\//g)].map((m) => ({ text: m[1], index: base + m.index }));
}

export function htmlComments(html) {
  const out = [];
  const blocks = [...html.matchAll(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi)];
  let from = 0;
  const outside = (to) => {
    for (const m of html.slice(from, to).matchAll(/<!--([\s\S]*?)-->/g)) out.push({ text: m[1], index: from + m.index });
  };
  for (const b of blocks) {
    const start = b.index + b[0].indexOf(">") + 1;
    outside(b.index);
    out.push(...(b[1].toLowerCase() === "style" ? cssComments(b[2], start) : jsComments(b[2], start)));
    from = b.index + b[0].length;
  }
  outside(html.length);
  return out;
}

export function commentsOf(file, text) {
  const all = file.endsWith(".css") ? cssComments(text) : file.endsWith(".html") ? htmlComments(text) : jsComments(text);
  const marks = all.filter((c) => /打包：(开始|结束)/.test(c.text));
  const generated = [];
  for (let k = 0; k + 1 < marks.length; k += 2) generated.push([marks[k].index, marks[k + 1].index]);
  return all.filter((c) => !generated.some(([a, b]) => c.index > a && c.index < b) && !KEEP.some((re) => re.test(c.text)) && c.text.trim());
}

function scan() {
  const files = execSync("git ls-files --cached --others --exclude-standard", { cwd: root, encoding: "utf8" }).split("\n").filter((f) => /\.(m?js|css|html)$/.test(f) && !SKIP.some((re) => re.test(f)) && existsSync(`${root}/${f}`));
  const found = {};
  for (const file of files) {
    const text = readFileSync(`${root}/${file}`, "utf8");
    const list = commentsOf(file, text).map((c) => ({ ...c, line: text.slice(0, c.index).split("\n").length }));
    if (list.length) found[file] = list;
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = Object.entries(scan()).flatMap(([file, list]) => list.map((c) => `${file}:${c.line}  ${c.text.trim().split("\n")[0].slice(0, 60)}`));
  if (!found.length) { console.log("没有注释"); process.exit(0); }
  console.log(`有 ${found.length} 条注释。不写注释：代码要解释时改名字、拆函数，或者写一个测试；外部平台的限制写进测试，前因后果写进提交说明。`);
  console.log("只有这几种能留：许可证（写成 /*! … */，压缩后才会留下）、带链接的说明（问题单、文档）、工具指令（eslint、@ts-）、拼接标记，以及用“外部：”开头、说明我们改不了的第三方平台行为（浏览器、Cloudflare、ESA、微信）的注释。");
  found.forEach((f) => console.log(`  ${f}`));
  process.exit(1);
}
