// 把排盘结果整理成报告页要用的数据：五行多少、五种关系、大运和流年的十神、相冲。
// 只做能直接从命盘推出来的部分；性格、比喻这类白话解读不在这里。

import { GAN, ZHI, GAN_WUXING, ZHI_WUXING, CANGGAN, shishenOf } from "./bazi-core.js";
import { shensha, shenshaAll, ganzhiRelations } from "./shensha.js";

export const ELEMENTS = ["木", "火", "土", "金", "水"];
const SHENG = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const KE = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

const ganEl = (g) => GAN_WUXING[GAN.indexOf(g)];
const zhiEl = (z) => ZHI_WUXING[ZHI.indexOf(z)];

// 十神统一显示名：原脚本的「偏官」大家更常叫「七杀」
export const showShishen = (s) => (s === "偏官" ? "七杀" : s);

// 两种关系的画面：谁生谁、谁克谁，用来讲依据
export const SHENG_PICTURE = {
  木: "木烧起来变成火", 火: "火烧完剩下灰土", 土: "土里挖出金属", 金: "金属上凝出水珠", 水: "水浇灌树木",
};
export const KE_PICTURE = {
  木: "树根扎进土里抓住土", 土: "土筑堤挡住水", 水: "水浇灭火", 火: "火熔化金属", 金: "金属做的斧头砍木",
};

/**
 * 以日主五行为中心的四种关系 + 同类。
 * 每项：{ key, label, element, picture, meaning, names }
 */
export function relations(me) {
  const shengMe = ELEMENTS.find((e) => SHENG[e] === me);
  const keMe = ELEMENTS.find((e) => KE[e] === me);
  return [
    // 给客户看的名字不用“克”：很多人一看到“克”就以为是坏事。“克”只是“管住”，堤坝管住水不是坏事
    { key: "shengMe", label: "滋养你", element: shengMe, picture: SHENG_PICTURE[shengMe],
      meaning: "照顾你的力量：长辈、学习、安全感", names: "正印、偏印" },
    { key: "meSheng", label: "你产出", element: SHENG[me], picture: SHENG_PICTURE[me],
      meaning: "你的产出：说的话、做的东西、才华", names: "食神、伤官" },
    { key: "keMe", label: "约束你", element: keMe, picture: KE_PICTURE[keMe],
      meaning: "约束你的力量：规矩、责任；女命里也看伴侣", names: "正官、七杀" },
    { key: "meKe", label: "你掌控", element: KE[me], picture: KE_PICTURE[me],
      meaning: "你能掌控的东西：财富、资源", names: "正财、偏财" },
  ];
}

/**
 * 五行多少。算法（流派之间差别很大，这里只求排出谁多谁少）：
 * 天干每个算 1；地支看藏干，本气 1、中气 0.5、余气 0.3；月支是出生季节，乘 1.5。
 */
export function wuxingStrength(pillars) {
  const score = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const count = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const where = { 木: [], 火: [], 土: [], 金: [], 水: [] };
  const POS = { year: "年", month: "月", day: "日", hour: "时" };
  for (const [k, p] of Object.entries(pillars)) {
    if (!p) continue;
    score[ganEl(p.gan)] += 1;
    count[ganEl(p.gan)] += 1;
    count[zhiEl(p.zhi)] += 1;
    where[ganEl(p.gan)].push(`${POS[k]}干「${p.gan}」`);
    where[zhiEl(p.zhi)].push(`${POS[k]}支「${p.zhi}」`);
    const mult = k === "month" ? 1.5 : 1;
    CANGGAN[p.zhi].forEach((g, i) => { score[ganEl(g)] += [1, 0.5, 0.3][i] * mult; });
  }
  const total = Object.values(score).reduce((a, b) => a + b, 0);
  const max = Math.max(...Object.values(score));
  return ELEMENTS.map((e) => {
    const share = score[e] / total;
    const level = share >= 0.28 ? "很多" : share >= 0.21 ? "多" : share >= 0.14 ? "适中" : share >= 0.07 ? "少" : "很少";
    return { element: e, score: score[e], share, bar: score[e] / max, level, count: count[e], where: where[e] };
  });
}

/**
 * 喜用神（扶抑法）：日主强就泄、耗，日主弱就生、扶。流派很多，这里只用最常见、最好讲清楚的一种。
 * 1. 帮你的一边 = 同类（比劫）+ 生你（印）的占比；月支属帮你的一边叫“得令”，再加 5 个百分点。
 * 2. ≥ 55% 身强，喜你生（食伤）、你克（财）；≤ 45% 身弱，喜生你（印）、同类（比劫）；中间算中和，按偏向给，并标明不明显。
 * 3. 有一种五行超过 60%，属于各派分歧很大的极端命盘，不下结论。
 */
export function xiyong(pillars, wuxing, me) {
  const share = Object.fromEntries(wuxing.map((w) => [w.element, w.share]));
  const shengMe = ELEMENTS.find((e) => SHENG[e] === me);
  const helpShare = share[me] + share[shengMe];
  const monthEl = zhiEl(pillars.month.zhi);
  const deling = monthEl === me || monthEl === shengMe;
  const index = helpShare + (deling ? 0.05 : 0);
  const extreme = wuxing.find((w) => w.share > 0.6);
  const base = { me, shengMe, helpShare, deling, monthZhi: pillars.month.zhi, monthEl, index, hourUnknown: !pillars.hour };
  if (extreme) return { ...base, verdict: "极端", extreme: extreme.element, elements: [] };
  const strong = index >= 0.5;
  const verdict = index >= 0.55 ? "身强" : index <= 0.45 ? "身弱" : strong ? "中和偏强" : "中和偏弱";
  const elements = strong ? [SHENG[me], KE[me]] : [shengMe, me];
  return { ...base, verdict, elements, ...lucky(elements) };
}

// 传统五行对应：颜色、方位、河图数（土的 10 在号码里按尾数 0 用）。
// 颜色按最通行的说法：木青绿、火红紫、土黄棕、金白金银、水黑蓝。米白、土黄这类浅暖色属土，不要写给金。
// 方位各写各的：金是西、水是北。合写成“西北”是错的，西北在八卦里是乾位，只对应金
// 每种颜色给一个色块用的色值，偏沉稳，和页面的墨色、铜色放在一起不扎眼
const LUCK = {
  木: { colors: [["青", "#3F7A72"], ["绿", "#5A8A4E"]], dir: "东", nums: [3, 8] },
  火: { colors: [["红", "#B8452F"], ["紫", "#74457E"]], dir: "南", nums: [2, 7] },
  土: { colors: [["黄", "#C99A2E"], ["棕", "#8A6040"]], dir: "本地", nums: [5, 0] },
  金: { colors: [["白", "#F4F3EF"], ["金", "#C2A14D"], ["银", "#B9BDC1"]], dir: "西", nums: [4, 9] },
  水: { colors: [["黑", "#1F2124"], ["蓝", "#2E5A85"]], dir: "北", nums: [1, 6] },
};
export function lucky(elements) {
  return {
    colors: elements.map((e) => ({ element: e, list: LUCK[e].colors.map(([name, hex]) => ({ name, hex })) })),
    directions: elements.map((e) => ({ element: e, dir: LUCK[e].dir })),
    numbers: elements.map((e) => ({ element: e, nums: LUCK[e].nums })),
  };
}

// 地支相冲：相隔 6 位
const isChong = (a, b) => Math.abs(ZHI.indexOf(a) - ZHI.indexOf(b)) === 6;

// 一组干支相对日主的十神：天干直接比，地支用本气
export function gzShishen(dayGan, gz) {
  const d = GAN.indexOf(dayGan);
  const g = showShishen(shishenOf(d, GAN.indexOf(gz[0])));
  const z = showShishen(shishenOf(d, GAN.indexOf(CANGGAN[gz[1]][0])));
  return `${g} · ${z}`;
}

/**
 * 格局（子平法，看出生月取格）。流派差别很大，这里只取最通行的一种，当作性格基调来读。
 * 1. 月支藏干里，有透到年、月、时天干上的就取透出的那个（本气优先）；都没透就取本气。
 * 2. 月支是辰戌丑未（四季末的土月，藏干杂）叫“杂气”；这时取到比劫，就改取下一个藏干。
 * 3. 取到比肩叫建禄格，劫财叫羊刃格（阳干）或月劫格（阴干），其余按十神叫“正官格”等。
 * 4. 再看天干里有没有常见的搭档，给一个组合名，比如正官遇印叫“官印相生”。
 */
const MUKU = "辰戌丑未";
const COMBOS = {
  正官: [[["正印", "偏印"], "官印相生"], [["正财", "偏财"], "财官相生"]],
  七杀: [[["正印", "偏印"], "杀印相生"], [["食神"], "食神制杀"]],
  正财: [[["正官", "七杀"], "财官双美"], [["食神", "伤官"], "食伤生财"]],
  偏财: [[["正官", "七杀"], "财官双美"], [["食神", "伤官"], "食伤生财"]],
  正印: [[["正官"], "官印相生"], [["七杀"], "杀印相生"]],
  偏印: [[["正官"], "官印相生"], [["七杀"], "杀印相生"]],
  食神: [[["正财", "偏财"], "食神生财"], [["七杀"], "食神制杀"]],
  伤官: [[["正印", "偏印"], "伤官佩印"], [["正财", "偏财"], "伤官生财"]],
  比肩: [[["正官"], "建禄用官"], [["正财", "偏财"], "建禄用财"]],
  劫财: [[["七杀"], "羊刃驾杀"], [["正官"], "羊刃用官"]],
};
// 外格：日柱或时柱本身就是某种特别组合，古书单独起了名字
const OUTER_DAY = {
  魁罡格: ["庚辰", "庚戌", "壬辰", "戊戌"],
  日贵格: ["丁酉", "丁亥", "癸巳", "癸卯"],
  日德格: ["甲寅", "丙辰", "戊辰", "庚辰", "壬戌"],
  日刃格: ["丙午", "戊午", "壬子"],
};
const JINSHEN = ["乙丑", "己巳", "癸酉"];

export function geju(p) {
  const d = GAN.indexOf(p.day.gan);
  const godOf = (g) => showShishen(shishenOf(d, GAN.indexOf(g)));
  const others = ["year", "month", "hour"].filter((k) => p[k]);
  const stems = others.map((k) => p[k].gan);
  const stemGods = stems.map(godOf);

  const mz = p.month.zhi;
  const zaqi = MUKU.includes(mz);
  const cang = CANGGAN[mz];
  const isBiJie = (g) => ["比肩", "劫财"].includes(godOf(g));
  let pick = cang.find((g) => stems.includes(g) && !(zaqi && isBiJie(g)));
  const tou = !!pick;
  if (!pick) pick = zaqi && isBiJie(cang[0]) ? cang.find((g) => !isBiJie(g)) || cang[0] : cang[0];
  const god = godOf(pick);
  const yang = d % 2 === 0;
  const name = (zaqi ? "杂气" : "") + (god === "比肩" ? "建禄格" : god === "劫财" ? (yang ? "羊刃格" : "月劫格") : `${god}格`);
  const combo = (COMBOS[god] || []).find(([need]) => need.some((n) => stemGods.includes(n)))?.[1] || null;

  const dayGz = p.day.gan + p.day.zhi;
  const outer = Object.keys(OUTER_DAY).filter((n) => OUTER_DAY[n].includes(dayGz));
  if (JINSHEN.includes(dayGz) || (p.hour && JINSHEN.includes(p.hour.gan + p.hour.zhi))) outer.push("金神格");
  if (p.hour) {
    const hg = godOf(p.hour.gan);
    const onlyHere = stemGods.filter((n) => n === hg).length === 1;
    if (hg === "偏财" && onlyHere) outer.push("时上偏财");
    if (hg === "七杀" && onlyHere) outer.push("时上一位贵");
    if (p.day.gan === "辛" && p.hour.gan + p.hour.zhi === "戊子") outer.push("六阴朝阳");
    const all = ["year", "month", "day", "hour"].map((k) => p[k]);
    if (all.every((q) => q.gan === p.day.gan)) outer.push("天元一气");
    if (all.every((q) => q.zhi === p.day.zhi)) outer.push("地支一气");
  }

  return { god, name, zaqi, tou, pick, combo, outer, yang };
}

export function buildReport(r, birthYear, nowYear) {
  const p = r.pillars;
  const me = ganEl(p.day.gan);
  const dayGanI = GAN.indexOf(p.day.gan);
  const age = nowYear - birthYear;

  const dayun = r.dayun.filter((y) => !y.xiaoyun).map((y, i) => ({
    ...y,
    index: i + 1,
    shishen: gzShishen(p.day.gan, y.gz),
    // 按真实的起运日期算在哪一步；老的命盘数据没有 startYear 时退回整岁算法
    isNow: y.startYear ? nowYear >= y.startYear && nowYear < y.startYear + 10 : age >= y.startAge && age < y.startAge + 10,
  }));

  const ly = r.currentGz;
  const POS = { year: "出生年", month: "出生月", day: "出生日", hour: "出生时" };
  const chong = Object.entries(p)
    .filter(([, q]) => q && isChong(q.zhi, ly[1]))
    .map(([k, q]) => ({ pos: POS[k], zhi: q.zhi }));

  const sha = shensha(p), shaAll = shenshaAll(p, r.sex);
  const table = ["year", "month", "day", "hour"].map((k) => {
    const q = p[k];
    if (!q) return { key: k, unknown: true };
    return {
      shensha: sha[k],
      shenshaAll: shaAll[k],
      key: k,
      gan: q.gan, zhi: q.zhi,
      ganEl: ganEl(q.gan), zhiEl: zhiEl(q.zhi),
      shishen: k === "day" ? "日主" : showShishen(q.shishen),
      canggan: CANGGAN[q.zhi],
      cangShishen: CANGGAN[q.zhi].map((g) => showShishen(shishenOf(dayGanI, GAN.indexOf(g)))),
    };
  });

  // 每种五行在命盘里实际出现的十神（天干 + 藏干，日主本身不算），给五行图标在圆圈旁边
  const GOD_ORDER = ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印"];
  const gods = Object.fromEntries(ELEMENTS.map((e) => [e, new Set()]));
  for (const t of table) {
    if (t.unknown) continue;
    if (t.key !== "day") gods[t.ganEl].add(t.shishen);
    t.canggan.forEach((g, i) => gods[ganEl(g)].add(t.cangShishen[i]));
  }
  const godsOf = Object.fromEntries(ELEMENTS.map((e) => [e, GOD_ORDER.filter((n) => gods[e].has(n))]));

  return {
    me,
    geju: geju(p),
    gods: godsOf,
    xiyong: xiyong(p, wuxingStrength(p), me),
    relations: relations(me),
    wuxing: wuxingStrength(p),
    dayun,
    nowStep: dayun.find((d) => d.isNow) || null,
    year: {
      gz: ly,
      year: r.currentYear,
      els: [ganEl(ly[0]), zhiEl(ly[1])],
      shishen: gzShishen(p.day.gan, ly),
      chong,
    },
    table,
    ganzhi: ganzhiRelations(p),
  };
}

export { ganEl, zhiEl, SHENG, KE };
