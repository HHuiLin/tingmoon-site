import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { wordHits, selfCheck } from "./writing-rules.mjs";
import { voiceProblems } from "../bazi/tools/check-voice.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

const SKIP = [
  /^bazi\/(try\.html|dist\/|vendor\/)/, /^\.claude\/skills\/[^/]+\/scripts\//, /^dist\//, /node_modules/, /^refs\//, /package(-lock)?\.json$/, /\.min\./, /tyme4ts/,
  /^bazi\/engine\/(cities|regions)\.js$/, /^bazi\/paid\/content\/.*\.json$/,
  /^(README|CLAUDE)\.md$/, /^bazi\/AGENTS\.md$/, /^tools\/(writing-rules|check-writing)\.mjs$/,
  /^bazi\/tools\/(check-content|check-voice|test-[^/]+)\.mjs$/,
];

export const ALLOW = [
  { file: /^(shufang\.html|src\/shufang\/)/, text: "AI 整理", why: "代码注释，说明书房读后感的来源，页面上不显示（2026-11-15 已去掉页面上的标注）" },
  { file: /^assets\/shufang\.json$/, text: '"_说明"', why: "数据文件里给自己看的说明，页面不读这个字段" },
  { file: /^assets\/shufang\.json$/, text: '"t": "', why: "读者划线和想法，是书里原文和读者原话，引文不改" },
  { file: /^bazi\/paid\/content\/index\.js$/, text: "真的在说吃饭的“吃”", why: "注释在解释 allow 字段怎么用" },
  { file: /^bazi\/paid\/account\.js$/, text: "Cloudflare 一定会带", why: "代码注释，说的是请求头，不是给读者的话" },
  { file: /^index\.html$/, text: "临听月", why: "旧首页，和新首页一起下线，不再改名" },
];

const lineOf = (text, index) => text.slice(0, index).split("\n").length;
const around = (text, index, len) => text.slice(Math.max(0, index - 10), index + len + 10).replace(/\s+/g, " ").trim();

function scanRepo() {
  const files = execSync("git ls-files --cached --others --exclude-standard", { cwd: root, encoding: "utf8" }).split("\n").filter((f) => /\.(html|js|mjs|css|md|json|svelte)$/.test(f) && !SKIP.some((re) => re.test(f)) && existsSync(`${root}/${f}`));
  const out = [];
  for (const file of files) {
    const text = readFileSync(`${root}/${file}`, "utf8");
    const lines = text.split("\n");
    for (const h of wordHits(text, { scope: file.startsWith("bazi/") ? "bazi" : "site" })) {
      const line = lineOf(text, h.index);
      if (ALLOW.some((a) => a.file.test(file) && lines[line - 1].includes(a.text))) continue;
      out.push({ where: `${file}:${line}`, rule: h.rule, word: h.word, said: around(text, h.index, h.word.length), fix: h.fix });
    }
  }
  return out;
}

function draftPart(md) {
  if (!md.includes("**改写**")) return md;
  const keep = new Array(md.length).fill(false);
  for (let s = md.indexOf("**改写**"); s !== -1; s = md.indexOf("**改写**", s + 1)) {
    const from = s + "**改写**".length;
    const ends = [md.indexOf("\n---", from), md.indexOf("\n## ", from), md.indexOf("**改写**", from)].filter((i) => i !== -1);
    const to = ends.length ? Math.min(...ends) : md.length;
    for (let i = from; i < to; i++) keep[i] = true;
  }
  return [...md].map((c, i) => (keep[i] || c === "\n" ? c : " ")).join("");
}

const OPEN_MAX = 3;
const DASH_PER_K = 2;

function scanDraft(file) {
  const md = readFileSync(file, "utf8");
  const text = draftPart(md);
  const out = [];
  for (const h of wordHits(text, { scope: "draft" })) out.push({ where: `${file}:${lineOf(text, h.index)}`, rule: h.rule, word: h.word, said: around(text, h.index, h.word.length), fix: h.fix });
  for (const m of text.matchAll(/[^。！？\n]+[。！？]?/g)) {
    const sentence = m[0].trim();
    if (!sentence || /^(#|\||-{3})/.test(sentence)) continue;
    for (const p of voiceProblems(sentence.replace(/^[-*>\s]+|\*\*/g, ""))) out.push({ where: `${file}:${lineOf(text, m.index)}`, rule: `正文验收·${p.rule}`, word: "", said: sentence, fix: "写成看过这张命盘的人在说话：只写这个人真实会遇到的情形，不留建议，不猜，不回看" });
  }
  const opens = new Map();
  text.split("\n").forEach((line, i) => {
    const t = line.trim();
    if (!t || /^(#|\||-{3}|\*\*[^*]+\*\*\s*$|>)/.test(t)) return;
    const head = t.replace(/^[-*\d.、\s]+|\*\*/g, "").replace(/[^\p{Script=Han}]/gu, "").slice(0, 4);
    if (head.length === 4) opens.set(head, [...(opens.get(head) || []), i + 1]);
  });
  const han = (text.match(/\p{Script=Han}/gu) || []).length;
  const dashes = (text.match(/——/g) || []).length;
  if (han && dashes * 1000 / han > DASH_PER_K) out.push({ note: true, where: file, rule: "破折号偏多（提示，不算失败）", word: "——", said: `${dashes} 处，每千字 ${(dashes * 1000 / han).toFixed(1)} 处`, fix: "逐处看：只是停顿或把结论悬着的，改成完整句子或逗号、句号；插入解释、要强调的留下" });
  for (const [head, at] of opens) if (at.length > OPEN_MAX) out.push({ note: true, where: `${file}:${at[0]}`, rule: "开头重复（提示，不算失败）", word: head, said: `“${head}”开头 ${at.length} 段，在第 ${at.slice(0, 8).join("、")}${at.length > 8 ? " 等" : ""} 行`, fix: "用上这一段自己的命盘事实起头；不要靠轮换开头的说法来错开" });
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const broken = selfCheck();
  if (broken.length) { console.log(`规则例句自检没过：${broken.join("、")}。改 tools/writing-rules.mjs 里这几条的 words、except 或例句`); process.exit(1); }
  const files = process.argv.slice(2);
  const found = files.length ? files.flatMap(scanDraft) : scanRepo();
  const byRule = new Map();
  for (const f of found) byRule.set(f.rule, [...(byRule.get(f.rule) || []), f]);
  for (const [rule, list] of byRule) {
    console.log(`\n${rule}（${list.length} 处）→ 改成：${list[0].fix}`);
    for (const f of list) console.log(`  ${f.where}  ${f.word ? `【${f.word}】` : ""}${f.said}`);
  }
  const bad = found.filter((f) => !f.note).length;
  console.log(bad ? `\n${bad} 处要改。确实不算违规的，加进 tools/check-writing.mjs 的 ALLOW 并写清原因` : files.length ? "\n样稿全部通过" : "\n写作扫描通过");
  process.exit(bad ? 1 : 0);
}
