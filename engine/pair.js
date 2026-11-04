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
// 五行“多”和全站一致：占整张命盘 21% 以上
const isMany = (rep, el) => rep.wuxing.find((w) => w.element === el).share >= 0.21;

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
      friend: "催你的那个人往往是真心为你好，但也可以说“我想慢一点”。",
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
  // 喜用神：你喜的五行 TA 命盘里多不多，反过来也看。命盘五行太集中、喜用神不下结论的，这一项跳过
  const iGet = me.xiyong.elements.filter((e) => isMany(ta, e));
  const tGet = ta.xiyong.elements.filter((e) => isMany(me, e));
  const vMe = godVoices(me)[0], vTa = godVoices(ta)[0];

  const type = he ? "he" : zhiChong ? "spark" : iGet.length && tGet.length ? "mutual"
    : rel === "same" ? "same" : rel.endsWith("Care") ? "care" : "push";

  // 每条记下它来自哪种搭配，最后把和搭配类型对应的那条排到最前面
  const good = [], rub = [];
  if (he) good.push(["he", "你们的日主相合，见面就容易有亲近感，话也说得到一块。"]);
  if (zhiHe) good.push(["", "你们的日支相合，生活节奏、过日子的习惯容易合拍。"]);
  if (iGet.length && tGet.length) good.push(["mutual", `你需要的${iGet.join("、")}，TA 命盘里多；TA 需要的${tGet.join("、")}，你命盘里多。在一起，两个人都容易觉得被补上了。`]);
  else if (iGet.length) good.push(["", `你需要的${iGet.join("、")}，TA 命盘里多。和 TA 在一起，你容易觉得踏实、被补上了。`]);
  else if (tGet.length) good.push(["", `TA 需要的${tGet.join("、")}，你命盘里多。TA 在你身边，容易觉得踏实、被补上了。`]);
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

