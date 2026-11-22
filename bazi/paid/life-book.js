// 一生命书：¥198。顺序是 这是你 → 你的一生 → 一生的路 → 总论，章节就是目录。
// 只取素材库里审定过的文字；有一条缺，整本返回 ready: false，页面不卖也不显示半本。
import { opensWith } from "../engine/catalog.js";
import { LAYERS, contentEntry } from "./content/index.js";
import { firstSay } from "./peek.js";
import { themesFull } from "./themes-full.js";
import { gzGods } from "../engine/themes.js";

const JIE = { 寅: "立春", 卯: "惊蛰", 辰: "清明", 巳: "立夏", 午: "芒种", 未: "小暑", 申: "立秋", 酉: "白露", 戌: "寒露", 亥: "立冬", 子: "大雪", 丑: "小寒" };
const TOPICS = ["童年和家庭", "学业", "父母", "伴侣", "子女", "朋友", "学校和老师", "心事", "身心节律", "晚年"];
const DOMAINS = [["career", "事业"], ["wealth", "财富"], ["love", "感情"], ["people", "人际"]];

const han = (s) => (String(s || "").match(/[一-鿿]/g) || []).length;
const hanAll = (v) => (Array.isArray(v) ? v.reduce((n, x) => n + hanAll(x), 0) : han(v));
const lists = (t, pairs) => pairs.filter(([k]) => t[k]?.length).map(([k, h]) => ({ h, list: t[k] }));

function domainBlocks(t) {
  return [
    ...(t.deep || []).map((text) => ({ text })),
    ...lists(t, [["hard", "缓一缓"], ["strengths", "你的优势"], ["cautions", "可以留意的地方"], ["advice", "建议"]]),
    ...(t.year ? [{ h: "今年", text: t.year }] : []),
    ...(t.basis ? [{ basis: t.basis }] : []),
  ];
}

// 一步大运在书里怎么排。标题上已经有干支和十神，所以素材第一段（报干支、讲十神、“常常要想的是”）
// 只留“这十年……”的句子；接着是整十年的话，最后是“前几年”“后几年”两段，换成读者自己的年份做小标题，
// 读者正在的那一半标“现在”。正文是写给成年人的，整段在 18 岁以前、或者 60 岁以后起运的大运，只读少年、长者那一段。
// 事业、感情、心态的分段（themes-full 的 stages）在大运页上读，书里不再讲第二遍。
function stepBlocks(d, main, tail, nowYear) {
  if (d.startAge + 9 < 18 || d.startAge >= 60) return [{ text: tail }];
  const [lead, ...rest] = main.split(/\n\n+/);
  const keep = lead.split(/(?<=。)/).filter((s) => s.startsWith("这十年") && !/天干|地支/.test(s)).join("");
  const y0 = d.startYear;
  const half = (i) => (y0
    ? { h: `${y0 + i * 5}–${y0 + i * 5 + 5} 年`, now: nowYear >= y0 + i * 5 && nowYear < y0 + i * 5 + 5 }
    : { h: `${d.startAge + i * 5}–${d.startAge + i * 5 + 4} 岁` });
  const which = (p) => (p.startsWith("前几年") ? 0 : p.startsWith("后几年") ? 1 : -1);
  const whole = rest.filter((p) => which(p) < 0);
  const halves = rest.filter((p) => which(p) >= 0).map((p) => ({ ...half(which(p)), text: p.replace(/^[前后]几年，?/, "") }));
  return [...(keep ? [{ text: keep }] : []), ...whole.map((text) => ({ text })), { text: tail }, ...halves];
}

export function lifeFull(rep, sex, chart, { preview = false } = {}) {
  const age = chart.currentYear - chart.birthYear;
  let missing = false;
  const text = (id) => {
    const e = contentEntry(id, { preview });
    if (!e) missing = true;
    return e?.body || "";
  };
  const pick = (layer) => LAYERS[layer].pick(rep, { age });
  const day = rep.table.find((t) => t.key === "day");
  const month = rep.table.find((t) => t.key === "month");
  const base = themesFull(rep, sex, chart);

  const [lingId, xiId] = pick("yueling").日干配月令;
  const fill = (s) => s.replaceAll("{喜用}", (rep.xiyong.elements || []).join("、"));
  const shishen = pick("shishen").十神落四柱.map((id) => {
    const [, pos, god] = id.split(".");
    return { h: `${pos} · ${god}`, text: text(id) };
  });

  const topics = pick("life");
  const steps = pick("dayun").一生的路;

  const chapters = [
    { id: "you", title: "这是你", sections: [
      { id: "you-day", title: `${day.gan}${day.zhi}日`, blocks: [{ text: text(pick("rizhu").日柱[0]) }] },
      { id: "you-month", title: `${JIE[month.zhi]}后的${day.gan}${day.ganEl}`, blocks: [{ text: text(lingId) }, { text: fill(text(xiId)) }] },
      { id: "you-gods", title: "十神在四柱", blocks: shishen },
    ] },
    { id: "life", title: "你的一生", sections: [
      ...TOPICS.filter((t) => topics[t]).map((t, i) => ({ id: `life-${i}`, title: t, blocks: [{ text: text(topics[t][0]) }] })),
      ...DOMAINS.filter(([k]) => base[k]).map(([k, title]) => ({ id: `life-${k}`, title, blocks: domainBlocks(base[k]) })),
    ] },
    { id: "road", title: "一生的路", sections: rep.dayun.map((d, i) => ({
      id: `road-${i}`, title: `${d.startAge}–${d.startAge + 9} 岁`, gz: d.gz, now: !!d.isNow,
      gods: [...new Set(gzGods(day.gan, d.gz))],
      blocks: stepBlocks(d, text(steps[i * 2]), text(steps[i * 2 + 1]), chart.currentYear),
    })) },
    { id: "end", title: "总论", sections: [
      { id: "end-one", title: "格局", blocks: [{ text: text(pick("zonglun").一生总论[0]) }] },
      ...((base.combos || []).length ? [{ id: "end-combos", title: "命盘里的组合", blocks: base.combos.map((c) => ({ h: c.name, text: [c.what, c.life].filter(Boolean).join("\n\n") })) }] : []),
      ...(base.comfort?.letter ? [{ id: "end-letter", title: "一封信", blocks: base.comfort.letter.map((text) => ({ text })) }] : []),
    ] },
  ];
  if (missing) return { ready: false };
  // 七个话题的第一段给买过“现在这段”的人，全文在书里。
  const topicsOut = TOPICS.filter((t) => topics[t]).map((title) => ({ title, first: text(topics[title][0]).split(/\n\n+/)[0] }));

  const lines = [pick("rizhu").日柱[0], lingId, topics.童年和家庭[0]].map((id) => firstSay(contentEntry(id, { preview })?.body)).filter(Boolean);
  const toc = chapters.map((c) => ({ id: c.id, title: c.title, items: c.sections.map((s) => ({ title: s.title, gz: s.gz, now: s.now })) }));
  // 开通后别的页也能读到的字：完整命盘和今年每个月。
  // 每步大运的事业、感情、心态不在书里重复，在大运页上读，同样算进来。
  const elsewhere = (base.plateChars || 0) + (base.months?.list || []).reduce((n, r) => n + han(r.note) + han(r.weather), 0)
    + (base.stages || []).reduce((n, s) => n + han(s.career) + han(s.love) + han(s.mind), 0);
  return { ready: true, chapters, toc, lines, topics: topicsOut, elsewhere };
}

const blockChars = (b) => han(b.h) + han(b.text) + hanAll(b.list || []) + han(b.basis);
export function lifeSize(full) {
  if (!full?.ready) return { life: 0 };
  const body = full.chapters.flatMap((c) => c.sections.flatMap((s) => s.blocks)).reduce((n, b) => n + blockChars(b), 0);
  return { life: body + full.elsewhere };
}
export const lifePeek = (full) => (full?.ready ? { ready: true, lines: full.lines, toc: full.toc, topics: full.topics.map(({ title }) => ({ title })) } : { ready: false, lines: [], toc: [], topics: [] });
export function lifeFor(full, skus) {
  const set = new Set(skus);
  if (opensWith(set, "life")) return full;
  const peek = lifePeek(full);
  return opensWith(set, "decade") && full?.ready ? { ...peek, topics: full.topics } : peek;
}
