import { fileURLToPath } from "node:url";
import { paiPan } from "../engine/bazi.js";
import { repOfChart } from "../engine/pair.js";
import { lifeFull } from "../paid/life-book.js";
import { voiceProblems } from "./check-voice.mjs";

export const BRANCH_SENTENCE = /(年干|月干|日干|时干|年支|月支|日支|时支)是[^，。]{1,4}的，|[^，。]{1,4}更重的，/;
export const ADULT_MATTERS = /生意|项目|进账|单位|上级|收入|工资|客户|同行|职位|事业|存款|房贷|买房|成家|伴侣|考核/;
const ADULT_FROM = 18;
const REPEAT_CLAUSE = 10;

export function lifeBookCharts(n = 500) {
  let seed = 20261110;
  const R = (k) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % k; };
  return Array.from({ length: n }, (_, i) => {
    const y = 1950 + R(75), sex = i % 2 ? "男" : "女";
    const r = paiPan({ calendar: "solar", year: y, month: 1 + R(12), day: 1 + R(28), time: { hour: R(24), minute: R(60) }, sex, city: null, now: { year: 2026 } });
    const x = r.result || r, pk = (q) => ({ gan: q.gan, zhi: q.zhi });
    return { sex, pillars: { year: pk(x.pillars.year), month: pk(x.pillars.month), day: pk(x.pillars.day), hour: pk(x.pillars.hour) }, birthYear: y, currentYear: 2026, currentGz: "丙午",
      dayun: (x.dayun?.steps || x.dayun).filter((d) => d.startAge !== undefined).map((d) => ({ gz: d.gz, startAge: d.startAge, startYear: d.startYear, startMonth: d.startMonth, startDay: d.startDay })) };
  });
}

const sentencesOf = (text) => String(text || "").replace(/\n+/g, "").split(/(?<=[。！？])/).map((s) => s.trim()).filter(Boolean);

function blockAges(section, block, chart) {
  const step = section.title.match(/^(\d+)–(\d+) 岁$/);
  if (!step) return null;
  const start = +step[1];
  const from = String(block.h || "").match(/^(\d{4})–\d{4} 年/);
  const y0 = chart.dayun[+section.id.replace("road-", "")]?.startYear;
  if (!from || !y0) return [start, start + 9];
  const half = Math.round((+from[1] - y0) / 5);
  return [start + half * 5, start + half * 5 + 4];
}

export function lifeBookProblems(full, chart) {
  const out = { voice: [], branch: [], repeat: [], youth: [] };
  const seen = new Map();
  for (const ch of full.chapters || []) for (const sec of ch.sections) for (const b of sec.blocks || []) {
    const where = `${ch.title}·${sec.title}${b.h ? "·" + b.h : ""}`;
    const text = b.text || "";
    for (const p of voiceProblems(text)) out.voice.push(`${where}｜${p.rule}｜${p.sentence}`);
    for (const s of sentencesOf(text)) {
      if (BRANCH_SENTENCE.test(s) || /\{[^}]*\}/.test(s)) out.branch.push(`${where}｜${s}`);
      for (const clause of s.split(/[，；：。！？]/).map((c) => c.trim()).filter((c) => c.length >= REPEAT_CLAUSE)) {
        const first = seen.get(clause);
        if (first && first !== sec.title) out.repeat.push(`${first} 和 ${sec.title}｜${clause}`);
        else if (!first) seen.set(clause, sec.title);
      }
    }
    const ages = blockAges(sec, b, chart);
    const youthBlock = ages && (ages[0] + ages[1]) / 2 < ADULT_FROM;
    if (youthBlock && ADULT_MATTERS.test(text)) out.youth.push(`${where}｜${text.slice(0, 60)}`);
  }
  return out;
}

export const BOOK_CHECKS = { voice: "过不了正文验收（含代码里写的文字）", branch: "把几种情况写在一起让读者对号入座，或者留着没填的占位", repeat: "不同小节之间有同一个分句（10 个字以上）", youth: "18 岁以前的段落写着成年人的事" };

export function lifeBookReport(charts = lifeBookCharts()) {
  const books = Object.fromEntries(Object.keys(BOOK_CHECKS).map((k) => [k, 0]));
  const examples = Object.fromEntries(Object.keys(BOOK_CHECKS).map((k) => [k, new Map()]));
  for (const c of charts) {
    const p = lifeBookProblems(lifeFull(repOfChart(c), c.sex, c), c);
    for (const k of Object.keys(BOOK_CHECKS)) {
      if (p[k].length) books[k]++;
      for (const x of new Set(p[k])) examples[k].set(x, (examples[k].get(x) || 0) + 1);
    }
  }
  return { books, examples, total: charts.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { books, examples, total } = lifeBookReport();
  for (const [k, name] of Object.entries(BOOK_CHECKS)) {
    console.log(`${name}：${books[k]} / ${total} 本`);
    [...examples[k]].sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([x, n]) => console.log(`  ${n} 本｜${x.slice(0, 110)}`));
  }
}
