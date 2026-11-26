import { GAN, ZHI, GAN_WUXING, ZHI_WUXING, CANGGAN, shishenOf } from "./bazi-core.js";
import { shensha, shenshaAll, ganzhiRelations } from "./shensha.js";

export const ELEMENTS = ["木", "火", "土", "金", "水"];
const SHENG = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const KE = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

const ganEl = (g) => GAN_WUXING[GAN.indexOf(g)];
const zhiEl = (z) => ZHI_WUXING[ZHI.indexOf(z)];

export const CANG_WEIGHTS = [1, 0.5, 0.3];
const MONTH_BRANCH_WEIGHT = 1.5;
export const SHARE_AT = { 很多: 0.28, 多: 0.21, 适中: 0.14, 少: 0.07 };
const levelOfShare = (share) => Object.keys(SHARE_AT).find((level) => share >= SHARE_AT[level]) || "很少";

const DELING_BONUS = 0.05;
const STRONG_FROM = 0.55;
const WEAK_UNTIL = 0.45;
const LEANS_STRONG_FROM = 0.5;
const EXTREME_SHARE_ABOVE = 0.6;

export const showShishen = (s) => (s === "偏官" ? "七杀" : s);

export const SHENG_PICTURE = {
  木: "木烧起来变成火", 火: "火烧完剩下灰土", 土: "土里挖出金属", 金: "金属上凝出水珠", 水: "水浇灌树木",
};
export const KE_PICTURE = {
  木: "树根扎进土里抓住土", 土: "土筑堤挡住水", 水: "水浇灭火", 火: "火熔化金属", 金: "金属做的斧头砍木",
};

export function relations(me) {
  const shengMe = ELEMENTS.find((e) => SHENG[e] === me);
  const keMe = ELEMENTS.find((e) => KE[e] === me);
  return [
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
    const mult = k === "month" ? MONTH_BRANCH_WEIGHT : 1;
    CANGGAN[p.zhi].forEach((g, i) => { score[ganEl(g)] += CANG_WEIGHTS[i] * mult; });
  }
  const total = Object.values(score).reduce((a, b) => a + b, 0);
  const max = Math.max(...Object.values(score));
  return ELEMENTS.map((e) => {
    const share = score[e] / total;
    return { element: e, score: score[e], share, bar: score[e] / max, level: levelOfShare(share), count: count[e], where: where[e] };
  });
}

export function xiyong(pillars, wuxing, me) {
  const share = Object.fromEntries(wuxing.map((w) => [w.element, w.share]));
  const shengMe = ELEMENTS.find((e) => SHENG[e] === me);
  const helpShare = share[me] + share[shengMe];
  const monthEl = zhiEl(pillars.month.zhi);
  const deling = monthEl === me || monthEl === shengMe;
  const index = helpShare + (deling ? DELING_BONUS : 0);
  const extreme = wuxing.find((w) => w.share > EXTREME_SHARE_ABOVE);
  const base = { me, shengMe, helpShare, deling, monthZhi: pillars.month.zhi, monthEl, index, hourUnknown: !pillars.hour };
  if (extreme) return { ...base, verdict: "极端", extreme: extreme.element, elements: [] };
  const strong = index >= LEANS_STRONG_FROM;
  const verdict = index >= STRONG_FROM ? "身强" : index <= WEAK_UNTIL ? "身弱" : strong ? "中和偏强" : "中和偏弱";
  const elements = strong ? [SHENG[me], KE[me]] : [shengMe, me];
  return { ...base, verdict, elements, ...lucky(elements) };
}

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

const isChong = (a, b) => Math.abs(ZHI.indexOf(a) - ZHI.indexOf(b)) === 6;

export function gzShishen(dayGan, gz) {
  const d = GAN.indexOf(dayGan);
  const g = showShishen(shishenOf(d, GAN.indexOf(gz[0])));
  const z = showShishen(shishenOf(d, GAN.indexOf(CANGGAN[gz[1]][0])));
  return `${g} · ${z}`;
}

const ZAQI_MONTH_ZHI = "辰戌丑未";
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
const OUTER_GE_BY_DAY_PILLAR = {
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
  const zaqi = ZAQI_MONTH_ZHI.includes(mz);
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
  const outer = Object.keys(OUTER_GE_BY_DAY_PILLAR).filter((n) => OUTER_GE_BY_DAY_PILLAR[n].includes(dayGz));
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
