// 素材检查：node tools/check-content.mjs，问题列在屏幕上，有问题退出码就是 1。npm test 里叫 content。
// 比重合率前去掉干支、日期和数字，防止靠换几个字冒充不同的内容。
import { fileURLToPath } from "node:url";
import { paiPan } from "../engine/bazi.js";
import { buildReport } from "../engine/report.js";
import { LAYERS } from "../paid/content/index.js";

export const OVERLAP_MAX = 0.4;
const CHARTS = 500;
const BANNED = ["立即", "限时", "最划算", "早鸟", "开运", "化解", "一定会", "必然"];
const BODY_VERBS = ["盯", "啃", "喂", "喷", "吐", "筛", "撞", "憋", "绷", "吃", "扛", "砸", "拽", "咬", "揪", "掐", "捅"];
// 对立的说法：“争”这一类一律不写（2026-11-22 定），写成“对手多”“好胜心强”“想要”“有分歧”
const CONFLICT = ["争", "抢", "吵", "较劲", "顶回去", "顶嘴", "斗气", "斗嘴"];
const LABELS = ["读书的料", "不好管", "没出息", "你不够踏实", "一事无成"]; // 给读者贴负面标签的说法，一律写轻
const SEASONS = ["春天", "夏天", "秋天", "冬天", "早春", "盛夏", "深秋", "寒冬", "立春", "雨水", "惊蛰", "春分", "清明", "谷雨", "立夏", "小满", "芒种", "夏至", "小暑", "大暑", "立秋", "处暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒"];

const STRIP = /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]|[甲乙丙丁戊己庚辛壬癸][木火土金水]|\d+|[一二三四五六七八九十]+月[一二三四五六七八九十]*日?/g;
const sentences = (s) => s.replace(STRIP, "").split(/[。！？\n]+/).map((x) => x.replace(/[，、：；“”\s]/g, "")).filter((x) => x.length >= 4);

const textOf = (e) => e.body || "";

export function makeCharts(n = CHARTS) {
  let seed = 20261110;
  const R = (k) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % k; };
  return Array.from({ length: n }, (_, i) => {
    const y = 1950 + R(70);
    const time = i % 5 === 4 ? null : { hour: R(24), minute: R(60) };
    const r = paiPan({ calendar: "solar", year: y, month: 1 + R(12), day: 1 + R(28), time, sex: i % 2 ? "男" : "女", city: null, now: { year: 2027 } });
    return { rep: buildReport(r.result || r, y, 2027), ctx: { age: 2027 - y } };
  });
}

export function checkContent(layers = LAYERS, charts = makeCharts()) {
  const problems = [];
  const notes = [];
  const push = (kind, text) => problems.push(`${kind}：${text}`);
  const all = new Map();

  for (const [key, layer] of Object.entries(layers)) {
    for (const e of layer.entries) {
      if (all.has(e.id)) push("id 重复", e.id);
      all.set(e.id, e);
      const allow = e.allow || [];
      if (!e.src || !String(e.src).trim()) push("来源为空", e.id);
      if (!e.body || !String(e.body).trim()) push("正文为空", e.id);
      const body = textOf(e);
      for (const w of BANNED) if (body.includes(w)) push("禁用词", `${e.id}：${w}`);
      const plain = body.replace(/筛选/g, ""); // 方案规定过程用“筛选”
      for (const w of BODY_VERBS) if (plain.includes(w) && !allow.includes(w)) push("身体感动词", `${e.id}：${w}`);
      for (const w of LABELS) if (body.includes(w)) push("负面标签", `${e.id}：${w}`);
      for (const w of CONFLICT) if (body.includes(w)) push("对立的说法", `${e.id}：${w}`);
      if (layer.noSeason) for (const w of SEASONS) if (body.includes(w)) push("季节词", `${e.id}：${w}`);
    }
  }

  for (const [key, layer] of Object.entries(layers)) {
    const used = new Set();
    const chapters = {};
    const missing = new Set(), pending = new Set();
    charts.forEach(({ rep, ctx }, n) => {
      const picked = layer.pick(rep, ctx);
      const texts = new Map();
      for (const [chapter, ids] of Object.entries(picked)) {
        (chapters[chapter] = chapters[chapter] || [])[n] = ids;
        for (const id of ids) {
          used.add(id);
          const e = all.get(id);
          if (!e) { missing.add(id); continue; }
          if (!e.ok) pending.add(id);
          const prev = texts.get(e.body);
          if (prev && prev !== id) push("同一本里整段重复", `${prev} 和 ${id}`);
          texts.set(e.body, id);
        }
      }
    });
    for (const id of missing) push("缺文字", `${layer.title} ${id}`);
    if (layer.release) for (const id of pending) push("未审定", `${layer.title} ${id}`);
    else if (pending.size) notes.push(`${layer.title}：${pending.size} 条未审定，这一层还没有打开 release`);
    const unused = layer.entries.filter((e) => !used.has(e.id)).map((e) => e.id);
    if (unused.length) notes.push(`${layer.title}：${charts.length} 张盘都没用到 ${unused.join("、")}`);

    for (const [chapter, list] of Object.entries(chapters)) {
      const books = [];
      list.forEach((ids) => {
        const set = new Set();
        let chars = 0;
        for (const id of ids || []) for (const s of sentences(all.has(id) ? textOf(all.get(id)) : "")) if (!set.has(s)) { set.add(s); chars += s.length; }
        if (chars) books.push({ set, chars });
      });
      let sum = 0, cnt = 0;
      for (let i = 0; i + 1 < books.length; i += 1) {
        const a = books[i], b = books[i + 1];
        let same = 0;
        for (const s of a.set) if (b.set.has(s)) same += s.length;
        sum += same / Math.min(a.chars, b.chars);
        cnt += 1;
      }
      if (layer.fixed?.includes(chapter)) continue; // 所有人读同一份的固定页，不算重合
      const rate = cnt ? sum / cnt : 0;
      notes.push(`${layer.title} · ${chapter}：两盘重合 ${(rate * 100).toFixed(1)}%`);
      if (rate > OVERLAP_MAX) push("重合超过 40%", `${layer.title} · ${chapter} ${(rate * 100).toFixed(1)}%`);
    }
  }
  return { problems: [...new Set(problems)], notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { problems, notes } = checkContent();
  notes.forEach((n) => console.log(n));
  console.log(problems.length ? `\n${problems.length} 个问题` : "\n素材检查通过");
  problems.forEach((p) => console.log(p));
  process.exit(problems.length ? 1 : 0);
}
