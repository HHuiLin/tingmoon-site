import { GAN, ZHI, CANGGAN, shishenOf } from "./bazi-core.js";
import { ganEl, zhiEl, SHENG, KE, SHARE_AT, showShishen, buildReport } from "./report.js";
import { godVoices, heWith, chongWith, GOD_ORDER, VOICES } from "./themes.js";

export const PAIR_RELATIONS = [
  { value: "lover", label: "伴侣" }, { value: "friend", label: "朋友" },
  { value: "family", label: "家人" }, { value: "work", label: "同事" },
];

const GAN_HE = ["甲己", "乙庚", "丙辛", "丁壬", "戊癸"];
const ganHe = (a, b) => GAN_HE.includes(a + b) || GAN_HE.includes(b + a);

export function elementPower(rep, el) {
  const w = rep.wuxing.find((x) => x.element === el);
  if (!w) return 0;
  const onStem = (w.where || []).some((s) => s.includes("干"));
  if (w.share >= SHARE_AT.很多 || (w.share >= SHARE_AT.多 && onStem)) return 3;
  if (w.share >= SHARE_AT.多 || (w.share >= SHARE_AT.适中 && onStem)) return 2;
  if (w.share >= SHARE_AT.少) return 1;
  return 0;
}

export function yongJi(rep) {
  const x = rep.xiyong;
  if (!x.elements.length) return null;
  const allButGuanSha = [x.shengMe, x.me, SHENG[x.me], KE[x.me]];
  return { yong: x.elements, ji: allButGuanSha.filter((e) => !x.elements.includes(e)) };
}

function powerSum(rep, list) {
  return list.reduce((sum, el) => sum + elementPower(rep, el), 0);
}

function powerPhrase(rep, list) {
  const word = { 3: "很足", 2: "有一些", 1: "有一点" };
  const parts = [];
  for (const level of [3, 2, 1]) {
    const hit = list.filter((el) => elementPower(rep, el) === level);
    if (hit.length) parts.push(`${hit.join("、")}${word[level]}`);
  }
  return parts.join("、");
}

export function yongshenComplement(me, ta) {
  const mine = yongJi(me), theirs = yongJi(ta);
  if (!mine || !theirs) return { skip: true, ab: null, ba: null, rank: null, both: false, helpA: null, helpB: null, strain: null, basis: [] };
  const ab = powerSum(ta, mine.yong) - powerSum(ta, mine.ji);
  const ba = powerSum(me, theirs.yong) - powerSum(me, theirs.ji);
  const helpOf = (net, host, list) => {
    if (net < 2) return null;
    const phrase = powerPhrase(host, list);
    return phrase ? { phrase, weight: net >= 4 ? 2 : 1 } : null;
  };
  const helpA = helpOf(ab, ta, mine.yong);
  const helpB = helpOf(ba, me, theirs.yong);
  const strainBits = [];
  if (ab <= -2) {
    const phrase = powerPhrase(ta, mine.ji);
    if (phrase) strainBits.push(`TA 命盘里，${phrase}，你要少靠。靠多了，事情会堆在你这里。`);
  }
  if (ba <= -2) {
    const phrase = powerPhrase(me, theirs.ji);
    if (phrase) strainBits.push(`你的命盘里，${phrase}，TA 要少靠。靠多了，事情会堆在 TA 这里。`);
  }
  const both = Boolean(helpA && helpB);
  let rank = 46;
  if (ab >= 4 && ba >= 4) rank = 90;
  else if ((ab >= 4 && ba >= 2) || (ba >= 4 && ab >= 2)) rank = 78;
  else if (ab >= 2 && ba >= 2) rank = 64;
  else if ((ab >= 2 && ba > -2) || (ba >= 2 && ab > -2)) rank = 52;
  else if (ab <= -4 && ba <= -4) rank = 16;
  else if (ab <= -2 || ba <= -2) rank = 32;
  const basis = [];
  if (helpA) basis.push(`TA 命盘里，你需要的${helpA.phrase}。`);
  if (helpB) basis.push(`你的命盘里，TA 需要的${helpB.phrase}。`);
  if (ab <= -2 && powerPhrase(ta, mine.ji)) basis.push(`TA 命盘里，${powerPhrase(ta, mine.ji)}，你要少靠。`);
  if (ba <= -2 && powerPhrase(me, theirs.ji)) basis.push(`你的命盘里，${powerPhrase(me, theirs.ji)}，TA 要少靠。`);
  return { skip: false, ab, ba, rank, both, helpA, helpB, strain: strainBits.join(""), basis };
}

function dayZhiNote(rep, zhi, self) {
  const pack = yongJi(rep);
  if (!pack) return null;
  const el = zhiEl(zhi);
  if (pack.yong.includes(el)) {
    return self
      ? `你的日支是${zhi}，属${el}，这是你需要的。意见不同时，你这边会先想一想。`
      : `TA 的日支是${zhi}，属${el}，这是 TA 需要的。意见不同时，TA 这边会先想一想。`;
  }
  if (!pack.ji.includes(el)) return null;
  const mild = rep.xiyong.verdict.startsWith("中和");
  const strong = rep.xiyong.verdict === "身强";
  if (self) {
    if (mild) return `你的日支是${zhi}，属${el}，${el}是你要少靠的。`;
    if (strong) return `你的日支是${zhi}，属${el}，${el}是你要少靠的。你的力量已经够。意见不同时，你常先动手。`;
    return `你的日支是${zhi}，属${el}，${el}是你要少靠的。${el}会再分走你的力量。意见不同时，这件事会先落到你这里。`;
  }
  if (mild) return `TA 的日支是${zhi}，属${el}，${el}是 TA 要少靠的。`;
  if (strong) return `TA 的日支是${zhi}，属${el}，${el}是 TA 要少靠的。TA 的力量已经够。意见不同时，TA 常先动手。`;
  return `TA 的日支是${zhi}，属${el}，${el}是 TA 要少靠的。${el}会再分走 TA 的力量。意见不同时，这件事会先落到 TA 这里。`;
}

export const PAIR_TYPES = {
  he: { line: "两个人见面容易亲近，话说得到一块。" },
  spark: { line: "作息和习惯差得开，也能互相带动。" },
  mutual: { line: "各自缺的那一块，正好在对方这里。" },
  care: { line: "一个多照顾对方，一个多被照顾。" },
  push: { line: "一个更常拿主意，一个更常跟着。" },
  same: { line: "想事情的方式很像，很多话不用解释。" },
};

export function dayRelation(a, b) {
  if (a === b) return "same";
  if (SHENG[b] === a) return "tCare";
  if (SHENG[a] === b) return "iCare";
  if (KE[b] === a) return "tPush";
  return "iPush";
}

export function pairMatch(me, ta, relation = "friend") {
  const dm = me.table.find((t) => t.key === "day"), dt = ta.table.find((t) => t.key === "day");
  const elMe = me.me, elTa = ta.me;
  const rel = dayRelation(elMe, elTa);
  const taGodForMe = showShishen(shishenOf(GAN.indexOf(dm.gan), GAN.indexOf(dt.gan)));
  const myGodForTa = showShishen(shishenOf(GAN.indexOf(dt.gan), GAN.indexOf(dm.gan)));
  const he = ganHe(dm.gan, dt.gan);
  const zhiHe = heWith(dm.zhi, dt.zhi), zhiChong = chongWith(dm.zhi, dt.zhi), zhiSame = dm.zhi === dt.zhi;
  const comp = yongshenComplement(me, ta);
  const vMe = godVoices(me)[0], vTa = godVoices(ta)[0];

  const type = he ? "he" : zhiChong ? "spark" : comp.both ? "mutual"
    : rel === "same" ? "same" : rel.endsWith("Care") ? "care" : "push";

  const good = [], rub = [];
  if (he) good.push(["he", "你们的日主相合，见面就容易有亲近感，话也说得到一块。"]);
  if (zhiHe) good.push(["", "你们的日支相合，生活节奏、过日子的习惯容易合拍。"]);
  if (comp.both) good.push(["mutual", `你需要的${comp.helpA.phrase}，在 TA 命盘里；TA 需要的${comp.helpB.phrase}，在你的命盘里。在一起，两个人都容易觉得被补上了。`]);
  else if (comp.helpA) good.push(["", `TA 命盘里，你需要的${comp.helpA.phrase}。和 TA 在一起，你容易觉得踏实、被补上了。`]);
  else if (comp.helpB) good.push(["", `你的命盘里，TA 需要的${comp.helpB.phrase}。TA 在你身边，容易觉得踏实、被补上了。`]);
  if (rel === "tCare") good.push(["care", `TA 的${elTa}生你的${elMe}，TA 在你身边，你容易安心。`]);
  if (rel === "iCare") good.push(["care", `你的${elMe}生 TA 的${elTa}，你在 TA 身边，TA 容易安心。`]);
  if (rel === "tPush") good.push(["push", `TA 的${elTa}管着你的${elMe}，TA 更常定方向。`]);
  if (rel === "iPush") good.push(["push", `你的${elMe}管着 TA 的${elTa}，你更常定方向。`]);
  if (rel === "same") good.push(["same", `你们的日主同是${elMe}，想事情的方式像，很多话不用解释。`]);
  if (vMe.god === vTa.god) good.push(["", `你们最重的倾向都是${vMe.god}（${vMe.tag}），常常想到一块去。`]);
  else good.push(["", `你最重的倾向是${vMe.god}（${vMe.tag}），TA 是${vTa.god}（${vTa.tag}）。遇事两个人看的角度不同，正好能互相提醒。`]);

  const who = (ta) => (ta ? "TA " : "你");
  if (zhiChong) rub.push("你们的日支相冲，作息、习惯差别大。");
  if (zhiChong) {
    const mine = dayZhiNote(me, dm.zhi, true), theirs = dayZhiNote(ta, dt.zhi, false);
    if (mine) rub.push(mine);
    if (theirs) rub.push(theirs);
  }
  if (comp.strain) rub.push(comp.strain);
  if (zhiSame) rub.push("你们的日支相同，脾气上的硬处也一样，谁都不想先让一步。");
  if (rel === "tPush" || rel === "iPush") rub.push(`${who(rel === "tPush")}管的那一面用多了，${who(rel === "iPush")}会想把节奏放慢。`);
  if (rel === "tCare" || rel === "iCare") rub.push(`${who(rel === "tCare")}照顾得多，事情会堆在这一边；${who(rel === "iCare")}被照顾得多，会等对方先动。`);
  if (rel === "same") rub.push("遇到同一种难事，两个人会停在同一个地方。");
  if (vMe.god === vTa.god) rub.push(`你们都${vMe.tag}。用过头时（${vMe.over}），两个人会一起这样。`);
  if (he) rub.push("亲近来得快，有分歧时反而不习惯说开。");

  const basis = [
    `你的日柱是${dm.gan}${dm.zhi}（日主${elMe}），TA 的日柱是${dt.gan}${dt.zhi}（日主${elTa}）。`,
    `TA 的日主对你来说是${taGodForMe}，你的日主对 TA 来说是${myGodForTa}。`,
    he ? `${dm.gan}和${dt.gan}是天干五合。` : null,
    zhiHe ? `${dm.zhi}和${dt.zhi}是地支六合。` : zhiChong ? `${dm.zhi}和${dt.zhi}是地支六冲。` : zhiSame ? `日支都是${dm.zhi}。` : `${dm.zhi}和${dt.zhi}之间没有合、冲。`,
    me.xiyong.elements.length ? `你的喜用神是${me.xiyong.elements.join("、")}。` : "你的命盘五行很集中，喜用神说法不一，这一项没算。",
    ta.xiyong.elements.length ? `TA 的喜用神是${ta.xiyong.elements.join("、")}。` : "TA 的命盘五行很集中，喜用神说法不一，这一项没算。",
    ...comp.basis,
  ].filter(Boolean);

  const t = PAIR_TYPES[type];
  return {
    type, line: t.line,
    good: [...good.filter(([k]) => k === type), ...good.filter(([k]) => k !== type)].map(([, s]) => s), rub, tip: "", basis,
    hourUnknown: me.xiyong.hourUnknown || ta.xiyong.hourUnknown,
  };
}

export function resultOfChart(c) {
  const d = GAN.indexOf(c.pillars.day.gan);
  const pillar = (q) => (q ? { gan: q.gan, zhi: q.zhi, shishen: shishenOf(d, GAN.indexOf(q.gan)) } : null);
  return {
    pillars: { year: pillar(c.pillars.year), month: pillar(c.pillars.month), day: pillar(c.pillars.day), hour: pillar(c.pillars.hour) },
    dayun: c.dayun.map((x) => ({ gz: x.gz, startAge: x.startAge, startYear: x.startYear, startMonth: x.startMonth, startDay: x.startDay, xiaoyun: false })),
    currentGz: c.currentGz, currentYear: c.currentYear, sex: c.sex,
  };
}

export function repOfChart(c) {
  return buildReport(resultOfChart(c), c.birthYear, c.currentYear);
}

