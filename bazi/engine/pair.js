// 双人匹配度（免费版）：两张命盘放在一起，看是哪种搭配、合得来在哪、容易卡在哪。
// 这个文件会公开发到网站上（试算页直接读），所以只放免费内容；合盘的详细解读（pairDetail）在 paid/pair-full.js，只在服务器上运行。
// 只用日柱和五行比，不用时柱：很多人知道对方生日，但不知道几点出生。
// 语气规矩同全站：不给分数、不说合不合适、不说好坏，只说两个人习惯上的差别和能做的一件事。

import { GAN, ZHI, CANGGAN, shishenOf } from "./bazi-core.js";
import { ganEl, zhiEl, SHENG, KE, showShishen, buildReport } from "./report.js";
import { godVoices, heWith, chongWith, GOD_ORDER, VOICES } from "./themes.js";

export const PAIR_RELATIONS = [
  { value: "lover", label: "伴侣" }, { value: "friend", label: "朋友" },
  { value: "family", label: "家人" }, { value: "work", label: "同事" },
];

const GAN_HE = ["甲己", "乙庚", "丙辛", "丁壬", "戊癸"];
const ganHe = (a, b) => GAN_HE.includes(a + b) || GAN_HE.includes(b + a);

// 一个五行在对方命盘里有多有力。沿用全站占比：28% 很多，21% 多，14% 适中，7% 少。
// 天干透出这个五行，升一档。返回 3 强、2 中、1 弱、0 无。这个数只参与计算，不写到页面上。
export function elementPower(rep, el) {
  const w = rep.wuxing.find((x) => x.element === el);
  if (!w) return 0;
  const shown = (w.where || []).some((s) => s.includes("干"));
  if (w.share >= 0.28 || (w.share >= 0.21 && shown)) return 3;
  if (w.share >= 0.21 || (w.share >= 0.14 && shown)) return 2;
  if (w.share >= 0.07) return 1;
  return 0;
}

// 喜用是现在这套扶抑已经取好的两个五行。忌是另外两个（生我、同我、我生、我管里没被选中的）。
// 管我的那个五行（官杀）这一期不算，和单人页的喜用神保持一致。
export function yongJi(rep) {
  const x = rep.xiyong;
  if (!x.elements.length) return null;
  const pool = [x.shengMe, x.me, SHENG[x.me], KE[x.me]];
  return { yong: x.elements, ji: pool.filter((e) => !x.elements.includes(e)) };
}

function powerSum(rep, list) {
  return list.reduce((sum, el) => sum + elementPower(rep, el), 0);
}

// 按强弱把五行说成“火很足、土有一些”。没有力量的不提。
function powerPhrase(rep, list) {
  const word = { 3: "很足", 2: "有一些", 1: "有一点" };
  const parts = [];
  for (const level of [3, 2, 1]) {
    const hit = list.filter((el) => elementPower(rep, el) === level);
    if (hit.length) parts.push(`${hit.join("、")}${word[level]}`);
  }
  return parts.join("、");
}

/**
 * 喜用互补。ab 是 TA 对你的净分（TA 在你喜用上的力量 − TA 在你要少靠的五行上的力量），ba 反过来。
 * rank 只用来看两边落在哪一档，不写到页面上。极端命盘（喜用神没结论）skip。
 */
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
  const helpA = helpOf(ab, ta, mine.yong); // TA 补你
  const helpB = helpOf(ba, me, theirs.yong); // 你补 TA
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

// 日支相冲时，说清这一支是需要的，还是要少靠的。没冲、或是极端命盘，不另写。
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

// 六种搭配：不分高低。line 是一句话；tip 按关系给“相处时可以做的一件事”
export const PAIR_TYPES = {
  he: {
    line: "两个人见面容易亲近，话说得到一块。",
    tip: {
      lover: "有分歧时，你可以当天对 TA 说开。",
      friend: "你可以约 TA 一起做一件新的事。",
      family: "有不同意见时，你可以直接对 TA 说。",
      work: "你可以把分工写给 TA。",
    },
  },
  spark: {
    line: "作息和习惯差得开，也能互相带动。",
    tip: {
      lover: "有分歧时，你可以和 TA 约好只说眼前这一件。",
      friend: "意见不同时，你和 TA 可以各说各的看法。",
      family: "你和 TA 可以各留一块自己说了算的地方。",
      work: "开会时，你和 TA 可以只谈这一件事。",
    },
  },
  mutual: {
    // line 发给对方看也要读得通，所以不写“你”“TA”
    line: "各自缺的那一块，正好在对方这里。",
    tip: {
      lover: "你可以谢谢 TA。",
      friend: "遇到难事，你可以先问问 TA 会怎么做。",
      family: "家里的事，可以按你和 TA 各自擅长的来分。",
      work: "你做不好的，可以交给 TA。",
    },
  },
  care: {
    line: "一个多照顾对方，一个多被照顾。",
    tip: null,
  },
  push: {
    line: "一个更常拿主意，一个更常跟着。",
    tip: null,
  },
  same: {
    line: "想事情的方式很像，很多话不用解释。",
    tip: {
      lover: "遇到同一件难事，你可以再问一个和 TA 想法不同的人。",
      friend: "遇到同一件难事，你和 TA 可以一起问一个想法不同的人。",
      family: "遇到难事，你可以再找一个人，也让 TA 找一个人。",
      work: "重要的决定，你可以再问一个和 TA 背景不同的人。",
    },
  },
};

// 相处时只留一件可以做的事，一句话说完。照顾、定方向要跟着谁在做而换，不再在后面补一句做法。
function pairTip(type, relation, rel) {
  if (type === "care") {
    const you = rel === "iCare";
    const row = {
      lover: ["你可以留一件事让 TA 来做。", "TA 可以留一件事让你来做。"],
      friend: ["你可以问 TA 最近怎么样。", "TA 可以问你最近怎么样。"],
      family: ["你可以把那一件对 TA 说出来。", "TA 可以把那一件对你说出来。"],
      work: ["你可以把一部分交给 TA。", "TA 可以把一部分交给你。"],
    }[relation] || ["你可以问 TA 最近怎么样。", "TA 可以问你最近怎么样。"];
    return row[you ? 0 : 1];
  }
  if (type === "push") return rel === "iPush" ? "TA 犹豫时，你可以先说一个方向。" : "你犹豫时，TA 可以先说一个方向。";
  const t = PAIR_TYPES[type];
  return t.tip[relation] || t.tip.friend;
}

// 日主之间是哪种关系（从“你”这边看 TA）：same 同类、tCare TA 生你、iCare 你生 TA、tPush TA 管你、iPush 你管 TA
export function dayRelation(a, b) {
  if (a === b) return "same";
  if (SHENG[b] === a) return "tCare";
  if (SHENG[a] === b) return "iCare";
  if (KE[b] === a) return "tPush";
  return "iPush";
}

/**
 * 两张命盘比一比。me、ta 是 buildReport 的结果；relation 是 PAIR_RELATIONS 里的 value。
 * 返回 { type, name, line, good: [...], rub: [...], tip, basis: [...], hourUnknown }
 * good、rub 按重要程度排，页面上先给第一条
 */
export function pairMatch(me, ta, relation = "friend") {
  const dm = me.table.find((t) => t.key === "day"), dt = ta.table.find((t) => t.key === "day");
  const elMe = me.me, elTa = ta.me;
  const rel = dayRelation(elMe, elTa);
  const tGod = showShishen(shishenOf(GAN.indexOf(dm.gan), GAN.indexOf(dt.gan))); // TA 对你是哪种十神
  const iGod = showShishen(shishenOf(GAN.indexOf(dt.gan), GAN.indexOf(dm.gan))); // 你对 TA 是哪种十神
  const he = ganHe(dm.gan, dt.gan);
  const zhiHe = heWith(dm.zhi, dt.zhi), zhiChong = chongWith(dm.zhi, dt.zhi), zhiSame = dm.zhi === dt.zhi;
  // 喜用互补看力量，不只看过不过 21%。极端命盘喜用神没结论，这一项跳过。rank 不写到页面上。
  const comp = yongshenComplement(me, ta);
  const vMe = godVoices(me)[0], vTa = godVoices(ta)[0];

  const type = he ? "he" : zhiChong ? "spark" : comp.both ? "mutual"
    : rel === "same" ? "same" : rel.endsWith("Care") ? "care" : "push";

  // 每条记下它来自哪种搭配，最后把和搭配类型对应的那条排到最前面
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

  // “TA”后面跟汉字时要空一格，和全站写法一致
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
    `TA 的日主对你来说是${tGod}，你的日主对 TA 来说是${iGod}。`,
    he ? `${dm.gan}和${dt.gan}是天干五合。` : null,
    zhiHe ? `${dm.zhi}和${dt.zhi}是地支六合。` : zhiChong ? `${dm.zhi}和${dt.zhi}是地支六冲。` : zhiSame ? `日支都是${dm.zhi}。` : `${dm.zhi}和${dt.zhi}之间没有合、冲。`,
    me.xiyong.elements.length ? `你的喜用神是${me.xiyong.elements.join("、")}。` : "你的命盘五行很集中，喜用神说法不一，这一项没算。",
    ta.xiyong.elements.length ? `TA 的喜用神是${ta.xiyong.elements.join("、")}。` : "TA 的命盘五行很集中，喜用神说法不一，这一项没算。",
    ...comp.basis,
  ].filter(Boolean);

  const t = PAIR_TYPES[type];
  return {
    type, line: t.line,
    good: [...good.filter(([k]) => k === type), ...good.filter(([k]) => k !== type)].map(([, s]) => s), rub, tip: pairTip(type, relation, rel), basis,
    hourUnknown: me.xiyong.hourUnknown || ta.xiyong.hourUnknown,
  };
}

// ===========================================================================
// 详细合盘：两个人四柱放在一起，一项一项对比，并说清楚“谁是谁、谁照顾谁”。
// 结构：谁是谁 → 综合对比 → 四柱对比 → 五行对比 → 十神对比 → 相处解读 → 大运对照
// 文字里的“你”是看这页的人，“TA ”是另一位（页面再把“TA ”换成对方的称呼）。语气规矩同上：不给分数、不说好坏。
// ===========================================================================

// 浏览器发给服务器、服务器再发给对方的命盘（只有四柱、性别、大运、年份），还原成排盘结果的样子；十神在这里重新算，不信任浏览器发来的。
// 大运的 startYear / startMonth / startDay 是真实起运日期，旧版本发来的没有，缺了就退回只按整岁算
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

