// 神煞 + 干支之间的合、冲、刑、害、破。
// 神煞流派很多，这里只收最常见的 14 个，查法都用通行口诀；干支关系只看命盘四柱之间，不含大运流年。

import { GAN, ZHI, GAN_WUXING, ZHI_WUXING } from "./bazi-core.js";

const KEYS = ["year", "month", "day", "hour"];
const POS = { year: "年", month: "月", day: "日", hour: "时" };
const ganEl = (g) => GAN_WUXING[GAN.indexOf(g)];
const zhiEl = (z) => ZHI_WUXING[ZHI.indexOf(z)];

// 三合局：申子辰水、寅午戌火、巳酉丑金、亥卯未木。桃花、驿马、华盖、将星都按这个分组查
const SANHE = [["申子辰", "水"], ["寅午戌", "火"], ["巳酉丑", "金"], ["亥卯未", "木"]];
const groupOf = (z) => SANHE.find(([g]) => g.includes(z))[0];
const BY_GROUP = {
  桃花: { 申子辰: "酉", 寅午戌: "卯", 巳酉丑: "午", 亥卯未: "子" },
  驿马: { 申子辰: "寅", 寅午戌: "申", 巳酉丑: "亥", 亥卯未: "巳" },
  华盖: { 申子辰: "辰", 寅午戌: "戌", 巳酉丑: "丑", 亥卯未: "未" },
  将星: { 申子辰: "子", 寅午戌: "午", 巳酉丑: "酉", 亥卯未: "卯" },
};
// 按日干（天乙、太极也看年干）查地支
const BY_GAN = {
  天乙贵人: { 甲: "丑未", 戊: "丑未", 乙: "子申", 己: "子申", 丙: "亥酉", 丁: "亥酉", 壬: "卯巳", 癸: "卯巳", 庚: "寅午", 辛: "寅午" },
  太极贵人: { 甲: "子午", 乙: "子午", 丙: "卯酉", 丁: "卯酉", 戊: "辰戌丑未", 己: "辰戌丑未", 庚: "寅亥", 辛: "寅亥", 壬: "巳申", 癸: "巳申" },
  文昌贵人: { 甲: "巳", 乙: "午", 丙: "申", 丁: "酉", 戊: "申", 己: "酉", 庚: "亥", 辛: "子", 壬: "寅", 癸: "卯" },
  禄神: { 甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳", 己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子" },
  // 羊刃只取阳干（阴干的羊刃各派说法不一）
  羊刃: { 甲: "卯", 丙: "午", 戊: "午", 庚: "酉", 壬: "子" },
};
// 按月支查：天德可能是天干也可能是地支，月德都是天干
const TIANDE = { 寅: "丁", 卯: "申", 辰: "壬", 巳: "辛", 午: "亥", 未: "甲", 申: "癸", 酉: "寅", 戌: "丙", 亥: "乙", 子: "巳", 丑: "庚" };
const YUEDE = { 申子辰: "壬", 寅午戌: "丙", 巳酉丑: "庚", 亥卯未: "甲" };
// 红鸾：按年支
const HONGLUAN = { 子: "卯", 丑: "寅", 寅: "丑", 卯: "子", 辰: "亥", 巳: "戌", 午: "酉", 未: "申", 申: "未", 酉: "午", 戌: "巳", 亥: "辰" };
const KUIGANG = ["庚辰", "庚戌", "壬辰", "戊戌"];

// 显示顺序：吉神在前
export const SHENSHA_ORDER = ["天乙贵人", "天德贵人", "月德贵人", "太极贵人", "文昌贵人", "禄神", "将星", "华盖", "驿马", "桃花", "红鸾", "羊刃", "魁罡", "空亡"];

// 日柱所在旬里轮空的两个地支
function kongwang(gan, zhi) {
  const start = (ZHI.indexOf(zhi) - GAN.indexOf(gan) + 12) % 12;
  return ZHI[(start + 10) % 12] + ZHI[(start + 11) % 12];
}

/** 每一柱上的神煞：{ year: [...], month: [...], day: [...], hour: [...] } */
export function shensha(pillars) {
  const p = pillars;
  const out = Object.fromEntries(KEYS.map((k) => [k, new Set()]));
  const each = (fn) => KEYS.forEach((k) => p[k] && fn(k, p[k]));
  const yearZ = p.year.zhi, dayZ = p.day.zhi, dayG = p.day.gan, yearG = p.year.gan, monthZ = p.month.zhi;

  for (const [name, table] of Object.entries(BY_GROUP)) {
    const hits = new Set([table[groupOf(yearZ)], table[groupOf(dayZ)]]);
    each((k, q) => hits.has(q.zhi) && out[k].add(name));
  }
  for (const [name, table] of Object.entries(BY_GAN)) {
    const froms = name === "天乙贵人" || name === "太极贵人" ? [dayG, yearG] : [dayG];
    const hits = froms.map((g) => table[g] || "").join("");
    each((k, q) => hits.includes(q.zhi) && out[k].add(name));
  }
  const td = TIANDE[monthZ], yd = YUEDE[groupOf(monthZ)];
  each((k, q) => {
    if (q.gan === td || q.zhi === td) out[k].add("天德贵人");
    if (q.gan === yd) out[k].add("月德贵人");
    if (q.zhi === HONGLUAN[yearZ]) out[k].add("红鸾");
  });
  if (KUIGANG.includes(dayG + dayZ)) out.day.add("魁罡");
  const kong = kongwang(dayG, dayZ);
  each((k, q) => k !== "day" && kong.includes(q.zhi) && out[k].add("空亡"));

  return Object.fromEntries(KEYS.map((k) => [k, p[k] ? SHENSHA_ORDER.filter((n) => out[k].has(n)) : null]));
}

// ---------------------------------------------------------------------------
// 干支关系
// ---------------------------------------------------------------------------
const GAN_HE = { 甲己: "土", 乙庚: "金", 丙辛: "水", 丁壬: "木", 戊癸: "火" };
const GAN_CHONG = ["甲庚", "乙辛", "丙壬", "丁癸"];
const ZHI_HE = { 子丑: "土", 寅亥: "木", 卯戌: "火", 辰酉: "金", 巳申: "水", 午未: "土" };
const ZHI_CHONG = ["子午", "丑未", "寅申", "卯酉", "辰戌", "巳亥"];
const ZHI_HAI = ["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"];
const ZHI_PO = ["子酉", "卯午", "辰丑", "未戌", "寅亥", "巳申"];
const XING = [["寅巳申", "无恩之刑"], ["丑戌未", "恃势之刑"], ["子卯", "无礼之刑"]];
const ZIXING = "辰午酉亥";
const SANHUI = [["寅卯辰", "木"], ["巳午未", "火"], ["申酉戌", "金"], ["亥子丑", "水"]];

// 返回口诀里的标准写法（如“午未”而不是“未午”），没有就返回空
const pairIn = (list, a, b) => list.find((s) => s === a + b || s === b + a) || "";
const pairKey = (obj, a, b) => pairIn(Object.keys(obj), a, b);

/**
 * 两柱（各有 gan、zhi）之间的天干合冲、地支合冲刑害破。四柱互相看，和大运、流年看命盘，用的是同一份规则。
 * 每项：{ part: "干"|"支", kind, name, hua?, huaOk?, sub? }
 */
function pairRelations(a, b, monthEl) {
  const out = [];
  let m;
  if ((m = pairKey(GAN_HE, a.gan, b.gan))) out.push({ part: "干", kind: "合", name: `${m}合化${GAN_HE[m]}`, hua: GAN_HE[m], huaOk: monthEl === GAN_HE[m] });
  if ((m = pairIn(GAN_CHONG, a.gan, b.gan))) out.push({ part: "干", kind: "冲", name: `${m}相冲` });
  const x = a.zhi, y = b.zhi;
  if ((m = pairKey(ZHI_HE, x, y))) out.push({ part: "支", kind: "合", name: `${m}合${ZHI_HE[m]}` });
  if ((m = pairIn(ZHI_CHONG, x, y))) out.push({ part: "支", kind: "冲", name: `${m}相冲` });
  const xing = XING.find(([g]) => x !== y && g.includes(x) && g.includes(y));
  if (xing) out.push({ part: "支", kind: "刑", name: `${[...xing[0]].filter((z) => z === x || z === y).join("")}相刑`, sub: xing[1] });
  if (x === y && ZIXING.includes(x)) out.push({ part: "支", kind: "刑", name: `${x}${y}自刑` });
  if ((m = pairIn(ZHI_HAI, x, y))) out.push({ part: "支", kind: "害", name: `${m}相害` });
  if ((m = pairIn(ZHI_PO, x, y))) out.push({ part: "支", kind: "破", name: `${m}相破` });
  return out;
}

/**
 * 一堆地支凑成三合、半合（有中间那个字才算半合）、三会。must 不为空时，只要带这个字的组合（大运流年用：必须是它凑齐的）。
 * 每项：{ kind, name, el, members }，members 是参与的地支
 */
function groupRelations(zhis, must) {
  const out = [];
  const wanted = (g) => !must || g.includes(must);
  for (const [g, el] of SANHE.filter(([g]) => wanted(g))) {
    const have = [...g].filter((z) => zhis.includes(z));
    if (have.length === 3) out.push({ kind: "三合", name: `${g}三合${el}局`, el, members: have });
    else if (have.length === 2 && have.includes(g[1])) out.push({ kind: "半合", name: `${have.join("")}半合${el}局`, el, members: have });
  }
  for (const [g, el] of SANHUI.filter(([g]) => wanted(g))) {
    if ([...g].every((z) => zhis.includes(z))) out.push({ kind: "三会", name: `${g}三会${el}方`, el, members: [...g] });
  }
  return out;
}

/**
 * 四柱之间的干支关系。每项：{ part: "干"|"支", kind, name, where, near, hua? }
 * kind：合 / 冲 / 刑 / 害 / 破 / 三合 / 半合 / 三会
 */
export function ganzhiRelations(pillars) {
  const ks = KEYS.filter((k) => pillars[k]);
  const monthEl = zhiEl(pillars.month.zhi);
  const out = [];

  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const where = `${POS[ks[i]]}${POS[ks[j]]}`;
    for (const r of pairRelations(pillars[ks[i]], pillars[ks[j]], monthEl)) out.push({ ...r, where, near: j - i === 1 });
  }

  // 参与的几柱，按年月日时的顺序写
  const posOf = (set) => ks.filter((k) => set.includes(pillars[k].zhi)).map((k) => POS[k]).join("");
  for (const { members, ...r } of groupRelations(ks.map((k) => pillars[k].zhi))) out.push({ part: "支", ...r, where: posOf(members), near: true });
  return out;
}

/**
 * 一组干支（大运 / 流年 / 流月）和命盘四柱（以及可选的另一组，比如流年再看大运）之间的关系。
 * subject: "癸未"；others: [{ key: "year"|"month"|"day"|"hour"|"dayun"|"liunian", gan, zhi }]
 * 每项：{ part: "干"|"支"|"柱", kind, name, key, hua?, huaOk?, el? }
 * 柱：伏吟（和那一柱一模一样）、反吟（天克地冲）。三合、三会只算因为这一组才凑齐的，key 记 "all"。
 */
export function luckRelations(subject, others, monthZhi) {
  const me = { gan: subject[0], zhi: subject[1] };
  const monthEl = zhiEl(monthZhi);
  const out = [];
  for (const o of others) {
    const rels = pairRelations(me, o, monthEl);
    for (const r of rels) out.push({ ...r, key: o.key });
    if (me.gan === o.gan && me.zhi === o.zhi) out.push({ part: "柱", kind: "伏吟", name: `${subject}伏吟`, key: o.key });
    else if (rels.some((r) => r.part === "干" && r.kind === "冲") && rels.some((r) => r.part === "支" && r.kind === "冲")) {
      out.push({ part: "柱", kind: "反吟", name: `${subject}${o.gan}${o.zhi}天克地冲`, key: o.key });
    }
  }
  const zhis = [...new Set([me.zhi, ...others.map((o) => o.zhi)])];
  for (const { members, ...r } of groupRelations(zhis, me.zhi)) out.push({ part: "支", ...r, key: "all" });
  return out;
}

// ---------------------------------------------------------------------------
// 全部神煞（45 个）：完整命盘的神煞一行按柱列全，每一种在 engine/terms.js 都有解释；
// 付费的“你命盘里的神煞”（paid/plate-full.js）只写上面 SHENSHA_ORDER 里的 14 个常见的；别的只参与解读（性格、感情、合盘的判断）。
// 流派很多，这里每个只取一种最通行的查法；元辰按“阳男阴女 / 阴男阳女”，需要性别，不传就跳过；
// 勾绞各派对“前三位、后三位”的说法不一，这里取：阳男阴女勾在年支后三位、绞在前三位，阴男阳女反过来。
// 没做：五行正印（查法各书不一）。
// ---------------------------------------------------------------------------
const zAt = (z, d) => ZHI[(ZHI.indexOf(z) + d + 120) % 12];
const MAP_Z = (s) => Object.fromEntries(s.split(" ").map((x) => [x[0], x[1]]));
const JINYU = MAP_Z("甲辰 乙巳 丙未 丁申 戊未 己申 庚戌 辛亥 壬丑 癸寅");
const GUOYIN = MAP_Z("甲戌 乙亥 丙丑 丁寅 戊丑 己寅 庚辰 辛巳 壬未 癸申");
const XUETANG = { 木: "亥", 火: "寅", 土: "申", 金: "巳", 水: "申" };
const CIGUAN = { 甲: "庚寅", 乙: "辛卯", 丙: "乙巳", 丁: "戊午", 戊: "丁巳", 己: "庚午", 庚: "壬申", 辛: "癸酉", 壬: "癸亥", 癸: "壬戌" };
const FUXING = { 甲: "寅子", 丙: "寅子", 乙: "卯丑", 癸: "卯丑", 戊: "申", 己: "未", 丁: "亥", 庚: "午", 辛: "巳", 壬: "辰" };
const HONGYAN = MAP_Z("甲午 乙午 丙寅 丁未 戊辰 己辰 庚戌 辛酉 壬子 癸申");
const LIUXIA = MAP_Z("甲酉 乙戌 丙未 丁申 戊巳 己午 庚辰 辛卯 壬亥 癸寅");
const JIESHA = { 申子辰: "巳", 寅午戌: "亥", 巳酉丑: "寅", 亥卯未: "申" };
const WANGSHEN = { 申子辰: "亥", 寅午戌: "巳", 巳酉丑: "申", 亥卯未: "寅" };
const ZAISHA = { 申子辰: "午", 寅午戌: "子", 巳酉丑: "卯", 亥卯未: "酉" };
const GUCHEN = { 亥: "寅", 子: "寅", 丑: "寅", 寅: "巳", 卯: "巳", 辰: "巳", 巳: "申", 午: "申", 未: "申", 申: "亥", 酉: "亥", 戌: "亥" };
const GUASU = { 亥: "戌", 子: "戌", 丑: "戌", 寅: "丑", 卯: "丑", 辰: "丑", 巳: "辰", 午: "辰", 未: "辰", 申: "未", 酉: "未", 戌: "未" };
const LIUE = { 子: "卯", 丑: "子", 寅: "酉", 卯: "午", 辰: "卯", 巳: "子", 午: "酉", 未: "午", 申: "卯", 酉: "子", 戌: "酉", 亥: "午" };
const DAY_SETS = {
  十灵日: ["甲辰", "乙亥", "丙辰", "丁酉", "戊午", "庚戌", "庚寅", "辛亥", "壬寅", "癸未"],
  六秀日: ["丙午", "丁未", "戊子", "戊午", "己丑", "己未"],
  阴差阳错: ["丙子", "丁丑", "戊寅", "辛卯", "壬辰", "癸巳", "丙午", "丁未", "戊申", "辛酉", "壬戌", "癸亥"],
  十恶大败: ["甲辰", "乙巳", "壬申", "丙申", "丁亥", "庚辰", "戊戌", "癸亥", "辛巳", "己丑"],
  孤鸾: ["乙巳", "丁巳", "辛亥", "戊申", "壬寅", "戊午", "壬子", "丙午"],
};
const TIANSHE = { 寅卯辰: "戊寅", 巳午未: "甲午", 申酉戌: "戊申", 亥子丑: "甲子" };
const GONGLU = [["癸亥", "癸丑"], ["癸丑", "癸亥"], ["丁巳", "丁未"], ["己未", "己巳"], ["戊辰", "戊午"]];
const DEXIU = { 寅午戌: ["丙丁", "戊癸"], 申子辰: ["壬癸戊己", "丙辛甲己"], 巳酉丑: ["庚辛", "乙庚"], 亥卯未: ["甲乙", "丁壬"] };
const SANQI = ["甲戊庚", "乙丙丁", "壬癸辛"];

export const SHENSHA_ALL = ["天乙贵人", "天德贵人", "文昌贵人", "月德贵人", "驿马", "将星", "金舆", "禄神", "词馆", "学堂", "国印", "太极贵人", "天德合", "月德合", "德秀贵人", "天医",
  "红鸾", "天喜", "三奇贵人", "福星贵人", "十灵日", "天赦日", "拱禄", "六秀日", "桃花", "华盖", "劫煞", "亡神", "魁罡", "金神", "羊刃", "灾煞", "孤辰", "寡宿", "红艳", "流霞", "元辰", "六厄",
  "空亡", "阴差阳错", "天罗地网", "勾绞", "十恶大败", "童子", "孤鸾"];

/** 全部神煞，每一柱一组：{ year: [...], month: [...], day: [...], hour: [...] }。sex（男/女）只用于元辰、勾绞 */
export function shenshaAll(pillars, sex) {
  const p = pillars, ks = KEYS.filter((k) => p[k]);
  const out = Object.fromEntries(KEYS.map((k) => [k, new Set()]));
  const mark = (k, n) => out[k].add(n);
  const zOn = (name, zs, fn = () => true) => ks.forEach((k) => { if (zs.includes(p[k].zhi) && fn(k)) mark(k, name); });
  const base = shensha(p);
  for (const k of ks) base[k].forEach((n) => mark(k, n));
  const yG = p.year.gan, yZ = p.year.zhi, mZ = p.month.zhi, dG = p.day.gan, dZ = p.day.zhi, dGz = dG + dZ;
  const gzOf = (k) => p[k].gan + p[k].zhi;

  zOn("金舆", JINYU[dG]);
  zOn("国印", (GUOYIN[dG] || "") + (GUOYIN[yG] || ""));
  zOn("学堂", XUETANG[ganEl(dG)]);
  ks.forEach((k) => { if (gzOf(k) === CIGUAN[dG]) mark(k, "词馆"); });
  zOn("福星贵人", (FUXING[dG] || "") + (FUXING[yG] || ""));
  zOn("红艳", HONGYAN[dG]);
  zOn("流霞", LIUXIA[dG]);
  for (const [name, table] of [["劫煞", JIESHA], ["亡神", WANGSHEN], ["灾煞", ZAISHA]]) zOn(name, table[groupOf(yZ)] + table[groupOf(dZ)]);
  zOn("孤辰", GUCHEN[yZ]);
  zOn("寡宿", GUASU[yZ]);
  zOn("六厄", LIUE[yZ]);
  zOn("天喜", zAt(HONGLUAN[yZ], 6));
  zOn("天医", zAt(mZ, -1));
  // 元辰、勾绞：看年干阴阳和性别
  if (sex === "男" || sex === "女") {
    const yang = GAN.indexOf(yG) % 2 === 0, same = (yang && sex === "男") || (!yang && sex === "女");
    zOn("元辰", zAt(yZ, same ? 7 : 5));
    zOn("勾绞", zAt(yZ, same ? 3 : -3) + zAt(yZ, same ? -3 : 3));
  }
  // 天德合、月德合：天德、月德的合伴
  const td = TIANDE[mZ], yd = YUEDE[groupOf(mZ)];
  const heG = (g) => Object.keys(GAN_HE).map((s) => (s[0] === g ? s[1] : s[1] === g ? s[0] : null)).find(Boolean);
  const heZ = (z) => Object.keys(ZHI_HE).map((s) => (s[0] === z ? s[1] : s[1] === z ? s[0] : null)).find(Boolean);
  ks.forEach((k) => {
    const q = p[k];
    if (GAN.includes(td) ? q.gan === heG(td) : q.zhi === heZ(td)) mark(k, "天德合");
    if (q.gan === heG(yd)) mark(k, "月德合");
  });
  // 德秀：该月的“德”“秀”两组天干在四柱天干里都出现才算
  const [de, xiu] = DEXIU[groupOf(mZ)], stems = ks.map((k) => p[k].gan);
  if ([...de].some((g) => stems.includes(g)) && [...xiu].some((g) => stems.includes(g))) ks.forEach((k) => { if (de.includes(p[k].gan) || xiu.includes(p[k].gan)) mark(k, "德秀贵人"); });
  // 三奇：年月日或月日时三个天干正好按顺序是一组
  for (let i = 0; i + 2 < KEYS.length; i++) {
    const t = KEYS.slice(i, i + 3);
    if (t.every((k) => p[k]) && SANQI.includes(t.map((k) => p[k].gan).join(""))) t.forEach((k) => mark(k, "三奇贵人"));
  }
  // 日柱类
  for (const [name, list] of Object.entries(DAY_SETS)) if (list.includes(dGz)) mark("day", name);
  const season = Object.keys(TIANSHE).find((g) => g.includes(mZ));
  if (season && TIANSHE[season] === dGz) mark("day", "天赦日");
  if (p.hour && GONGLU.some(([d, h]) => d === dGz && h === gzOf("hour"))) { mark("day", "拱禄"); mark("hour", "拱禄"); }
  ["day", "hour"].forEach((k) => { if (p[k] && JINSHEN_SET.includes(gzOf(k))) mark(k, "金神"); });
  // 天罗（戌亥）、地网（辰巳）：四柱地支里两个字都有才算
  const zs = ks.map((k) => p[k].zhi);
  if (zs.includes("戌") && zs.includes("亥")) zOn("天罗地网", "戌亥");
  if (zs.includes("辰") && zs.includes("巳")) zOn("天罗地网", "辰巳");
  // 童子：春秋生人日支或时支见寅子，冬夏生人见卯未辰（只看季节，不看纳音）
  const spring = "寅卯辰申酉戌".includes(mZ);
  ["day", "hour"].forEach((k) => { if (p[k] && (spring ? "寅子" : "卯未辰").includes(p[k].zhi)) mark(k, "童子"); });

  return Object.fromEntries(KEYS.map((k) => [k, p[k] ? SHENSHA_ALL.filter((n) => out[k].has(n)) : null]));
}
const JINSHEN_SET = ["乙丑", "己巳", "癸酉"];
