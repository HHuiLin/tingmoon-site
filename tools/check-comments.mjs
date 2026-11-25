import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const BASELINE = `${root}/tools/comment-baseline.json`;

const SKIP = [/^bazi\/(dist|vendor)\//, /^dist\//, /node_modules/, /^refs\//, /\.min\./, /tyme4ts/, /^tools\/comment-baseline\.json$/, /^\.claude\/skills\/[^/]+\/scripts\//];

const KEEP = [
  /https?:\/\//,
  /^\s*(eslint|@ts-|prettier-ignore|global\s|@license|@preserve|#\s*source(Mapping)?URL)/,
  /License|Copyright/,
  /(打包|设计|词条)：(开始|结束)/,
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

const hashOf = (text) => createHash("sha1").update(text.replace(/\s+/g, " ").trim()).digest("hex").slice(0, 10);

function scan() {
  const files = execSync("git ls-files --cached --others --exclude-standard", { cwd: root, encoding: "utf8" }).split("\n").filter((f) => /\.(m?js|css|html)$/.test(f) && !SKIP.some((re) => re.test(f)));
  const found = {};
  for (const file of files) {
    const text = readFileSync(`${root}/${file}`, "utf8");
    const list = commentsOf(file, text).map((c) => ({ ...c, hash: hashOf(c.text), line: text.slice(0, c.index).split("\n").length }));
    if (list.length) found[file] = list;
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  const found = scan();
  let base = {};
  try { base = JSON.parse(readFileSync(BASELINE, "utf8")); } catch {}

  if (mode === "--init") {
    const out = Object.fromEntries(Object.entries(found).map(([f, list]) => [f, list.map((c) => c.hash).sort()]));
    writeFileSync(BASELINE, `${JSON.stringify(out, null, 1)}\n`);
    console.log(`记下了 ${Object.values(out).flat().length} 条现有注释，分布在 ${Object.keys(out).length} 个文件`);
    process.exit(0);
  }

  const added = [];
  const shrunk = {};
  for (const [file, list] of Object.entries(found)) {
    const known = new Map();
    for (const h of base[file] || []) known.set(h, (known.get(h) || 0) + 1);
    for (const c of list) if (known.get(c.hash)) known.set(c.hash, known.get(c.hash) - 1); else added.push(c.line ? `${file}:${c.line}  ${c.text.trim().split("\n")[0].slice(0, 60)}` : file);
  }
  for (const [file, hashes] of Object.entries(base)) {
    const now = new Map();
    for (const c of found[file] || []) now.set(c.hash, (now.get(c.hash) || 0) + 1);
    const kept = hashes.filter((h) => now.get(h) && now.set(h, now.get(h) - 1));
    if (kept.length !== hashes.length) shrunk[file] = kept;
  }

  if (mode === "--shrink") {
    for (const [file, kept] of Object.entries(shrunk)) if (kept.length) base[file] = kept; else delete base[file];
    writeFileSync(BASELINE, `${JSON.stringify(base, null, 1)}\n`);
    console.log(`底数减掉 ${Object.keys(shrunk).length} 个文件里已删的注释，还剩 ${Object.values(base).flat().length} 条`);
    process.exit(0);
  }

  const left = Object.values(base).flat().length;
  if (added.length) {
    console.log(`新加了 ${added.length} 条注释。不写注释：代码要解释时改名字、拆函数，或者写一个测试；外部平台的限制写进测试，前因后果写进提交说明。`);
    console.log("只有这几种能留：许可证、带链接的说明（问题单、文档）、工具指令（eslint、@ts-）、拼接标记，以及用“外部：”开头、说明我们改不了的第三方平台行为（浏览器、Cloudflare、ESA、微信）的注释。");
    added.forEach((a) => console.log(`  ${a}`));
  }
  if (Object.keys(shrunk).length) console.log(`\n有 ${Object.keys(shrunk).length} 个文件删了注释，跑 node tools/check-comments.mjs --shrink 把底数调低（只会变少）`);
  if (!added.length && !Object.keys(shrunk).length) console.log(`没有新注释。旧注释还剩 ${left} 条，只减不增，用 /no-comments 分批清`);
  process.exit(added.length || Object.keys(shrunk).length ? 1 : 0);
}
