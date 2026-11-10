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
    if (phrase) strainBits.push(`TA 命盘里，${phrase}，你要少靠。靠多了，你容易累。`);
  }
  if (ba <= -2) {
    const phrase = powerPhrase(me, theirs.ji);
    if (phrase) strainBits.push(`你的命盘里，${phrase}，TA 要少靠。靠多了，TA 容易累。`);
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
      ? `你的日支是${zhi}，属${el}，这是你需要的。意见不同时，你容易先不踏实。`
      : `TA 的日支是${zhi}，属${el}，这是 TA 需要的。意见不同时，TA 容易先不踏实。`;
  }
  if (!pack.ji.includes(el)) return null;
  const mild = rep.xiyong.verdict.startsWith("中和");
  const strong = rep.xiyong.verdict === "身强";
  if (self) {
    if (mild) return `你的日支是${zhi}，属${el}，${el}是你要少靠的。`;
    if (strong) return `你的日支是${zhi}，属${el}，${el}是你要少靠的。你的力量已经够。意见不同时，你容易抢着做。`;
    return `你的日支是${zhi}，属${el}，${el}是你要少靠的。${el}会再分走你的力量。意见不同时，你容易先累。`;
  }
  if (mild) return `TA 的日支是${zhi}，属${el}，${el}是 TA 要少靠的。`;
  if (strong) return `TA 的日支是${zhi}，属${el}，${el}是 TA 要少靠的。TA 的力量已经够。意见不同时，TA 容易抢着做。`;
  return `TA 的日支是${zhi}，属${el}，${el}是 TA 要少靠的。${el}会再分走 TA 的力量。意见不同时，TA 容易先累。`;
}

// 六种搭配：不分高低。line 是一句话；tip 按关系给“相处时可以做的一件事”
export const PAIR_TYPES = {
  he: {
    name: "一见如故型",
    line: "两个人的日主相合，像天生会被对方吸引，很容易聊到一起。",
    tip: {
      lover: "亲近来得快，吵架也别憋着。有分歧时，当天把话说开。",
      friend: "聊得来是福气。偶尔约一件新的事一起做，别只停在聊天。",
      family: "你们本来就亲，有不同意见时，直接说出来，比互相猜好。",
      work: "合作起来顺手，但别因为关系好就省掉把分工写清楚。",
    },
  },
  spark: {
    name: "火花型",
    line: "两个人的日支相冲，节奏和习惯差别大，容易争，也容易互相激发。",
    tip: {
      lover: "吵完很快和好是你们的本事。吵之前先约好：不翻旧账。",
      friend: "意见不同时，把它当成两种看法，不用分出谁对谁错。",
      family: "生活习惯差别大，给彼此留一块各自说了算的地方。",
      work: "开会容易争，争完方案常常更好。争的是事，不是人。",
    },
  },
  mutual: {
    name: "互相补位型",
    // line 也会画到分享图上，发给对方看，所以不写“你”“TA”
    line: "两个人各自缺的那一块，正好是对方命盘里多的。在一起，像互相补上了。",
    tip: {
      lover: "你们互相补的地方，正是对方最需要的。把“谢谢你”说出口。",
      friend: "遇到难事时，可以先想想对方会怎么做，常常能找到出路。",
      family: "你们各有长处，家里的事按擅长分工，比平均分更省心。",
      work: "按各自擅长的分工，一个人做不好的，两个人能做好。",
    },
  },
  care: {
    name: "一个照顾一个型",
    line: "一方的日主生另一方的日主，像一个在照顾，一个被照顾。",
    tip: {
      lover: "照顾人的一方也需要被照顾。被照顾的一方，偶尔反过来照顾一次。",
      friend: "被照顾的一方，记得主动问一句“你最近怎么样”。",
      family: "付出多的那一方，累了要说出来，别等对方猜。",
      work: "带人的一方，适当放手；被带的一方，多试着自己拿主意。",
    },
  },
  push: {
    name: "一个推一个型",
    line: "一方的日主管着另一方的日主，一个给压力，也给方向。",
    tip: {
      lover: "推的一方，先听完再给意见；被推的一方，想要什么直接说。",
      friend: "催人的一方往往是为对方好，被催的一方也可以说“我想慢一点”。",
      family: "提要求之前先问问对方的想法，压力就会变成支持。",
      work: "一个定方向，一个去落实。定方向的人记得给对方留出余地。",
    },
  },
  same: {
    name: "同频型",
    line: "两个人的日主是同一种五行，想事情的方式很像，很多话不用解释。",
    tip: {
      lover: "你们容易一起卡在同一件事上。卡住时，找第三个人听听意见。",
      friend: "你们很懂彼此，也容易一起钻牛角尖。偶尔拉对方出去换换脑子。",
      family: "相处起来省心，但遇到难事别两个人一起闷着，找人说说。",
      work: "配合默契，但看问题的角度也一样。重要决定，多问一个不同背景的人。",
    },
  },
};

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
  if (rel === "tPush") good.push(["push", `TA 的${elTa}管着你的${elMe}，你犹豫时，TA 常能推你一把。`]);
  if (rel === "iPush") good.push(["push", `你的${elMe}管着 TA 的${elTa}，TA 犹豫时，你常能推 TA 一把。`]);
  if (rel === "same") good.push(["same", `你们的日主同是${elMe}，想事情的方式像，很多话不用解释。`]);
  if (vMe.god === vTa.god) good.push(["", `你们最重的倾向都是${vMe.god}（${vMe.tag}），常常想到一块去。`]);
  else good.push(["", `你最重的倾向是${vMe.god}（${vMe.tag}），TA 是${vTa.god}（${vTa.tag}）。遇事两个人看的角度不同，正好能互相提醒。`]);

  // “TA”后面跟汉字时要空一格，和全站写法一致
  const who = (ta) => (ta ? "TA " : "你");
  if (zhiChong) rub.push("你们的日支相冲，作息、习惯差别大，容易为小事争起来。");
  if (zhiChong) {
    const mine = dayZhiNote(me, dm.zhi, true), theirs = dayZhiNote(ta, dt.zhi, false);
    if (mine) rub.push(mine);
    if (theirs) rub.push(theirs);
  }
  if (comp.strain) rub.push(comp.strain);
  if (zhiSame) rub.push("你们的日支相同，脾气上的硬处也一样，谁都不想先让一步。");
  if (rel === "tPush" || rel === "iPush") rub.push(`${who(rel === "tPush")}管的那一面用多了，${who(rel === "iPush")}会觉得喘不过气。`);
  if (rel === "tCare" || rel === "iCare") rub.push(`${who(rel === "tCare")}照顾得多，容易累；${who(rel === "iCare")}被照顾惯了，容易等对方先动。`);
  if (rel === "same") rub.push("你们的盲点也一样，遇到同一种难事，容易一起卡住。");
  if (vMe.god === vTa.god) rub.push(`你们都${vMe.tag}。用过头时（${vMe.over}），两个人会一起这样，没人拉一把。`);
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
    type, name: t.name, line: t.line,
    good: [...good.filter(([k]) => k === type), ...good.filter(([k]) => k !== type)].map(([, s]) => s), rub, tip: t.tip[relation] || t.tip.friend, basis,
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

