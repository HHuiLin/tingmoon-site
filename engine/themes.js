// 四个生活主题（事业、财运、感情、人际）的命盘信号 + 免费版的一句话。
// 这个文件会公开发到网站上（试算页直接读），所以只放免费内容；
// 付费的完整版在 paid/ 里，只在服务器上运行（见 paid/registry.js）。
// 语气规矩：只说倾向和建议，不说好坏、不打包票；不写健康和离婚、灾祸这类判断。

import { GAN, ZHI, CANGGAN, shishenOf } from "./bazi-core.js";
import { ganEl, zhiEl, SHENG, KE, ELEMENTS, showShishen } from "./report.js";

// 十神归成五类
export const FAMILY_OF = {
  比肩: "比劫", 劫财: "比劫", 食神: "食伤", 伤官: "食伤", 正财: "财", 偏财: "财",
  正官: "官杀", 七杀: "官杀", 正印: "印", 偏印: "印",
};
export const FAMILY_PLAIN = {
  比劫: "同类（比劫）", 食伤: "你的产出（食伤）", 财: "财星", 官杀: "约束你的力量（官杀）", 印: "照顾你的力量（印）",
};
const POS = { year: "年柱", month: "月柱", day: "日支", hour: "时柱" };
// 传统上每一柱大致对应的人生阶段和关系
export const POS_MEAN = { 年柱: "早年和家里", 月柱: "工作和收入", 日支: "你自己和伴侣", 时柱: "中年以后和晚辈" };

/**
 * 每一类十神在命盘里有多少、出现在哪：天干算 1 份，地支藏干本气 1 份、中气半份、余气三成。
 * 日柱天干是你自己，不算。返回 { 财: { score, level, el, fav, zheng, pian, tou: [位置], where: [位置] }, ... }
 */
export function familyStrength(rep) {
  const me = rep.me;
  const shengMe = ELEMENTS.find((e) => SHENG[e] === me);
  const keMe = ELEMENTS.find((e) => KE[e] === me);
  const EL = { 比劫: me, 食伤: SHENG[me], 财: KE[me], 官杀: keMe, 印: shengMe };
  const fav = rep.xiyong.elements;
  const out = Object.fromEntries(Object.keys(EL).map((f) => [f, { score: 0, zheng: 0, pian: 0, tou: [], where: [] }]));
  const add = (name, w, pos, isStem) => {
    const f = out[FAMILY_OF[name]];
    f.score += w;
    // 每类里阳阴两个：正财/正官/正印/食神/比肩 算“正”的一边
    if (["正财", "正官", "正印", "食神", "比肩"].includes(name)) f.zheng += w; else f.pian += w;
    if (isStem && !f.tou.includes(pos)) f.tou.push(pos);
    if (!f.where.includes(pos)) f.where.push(pos);
  };
  for (const t of rep.table) {
    if (t.unknown) continue;
    if (t.key !== "day") add(t.shishen, 1, POS[t.key], true);
    t.cangShishen.forEach((n, i) => add(n, [1, 0.5, 0.3][i], POS[t.key], false));
  }
  for (const [f, v] of Object.entries(out)) {
    v.el = EL[f];
    v.fav = fav.includes(EL[f]);
    v.level = v.score === 0 ? "无" : v.score < 1 ? "少" : v.score < 3 ? "适中" : "多";
  }
  return out;
}

// 感情看的“星”：传统上男命看财星，女命看官杀
export const spouseFamily = (sex) => (sex === "男" ? "财" : "官杀");

export function signals(rep, sex) {
  const fam = familyStrength(rep);
  const day = rep.table.find((t) => t.key === "day");
  const allSha = rep.table.flatMap((t) => t.shensha || []);
  return {
    fam,
    geju: rep.geju,
    sex,
    palace: { zhi: day.zhi, god: day.cangShishen[0] },
    spouse: spouseFamily(sex),
    helpers: ["天乙贵人", "天德贵人", "月德贵人"].filter((n) => allSha.includes(n)),
    romance: ["桃花", "红鸾"].filter((n) => allSha.includes(n)),
    hourUnknown: rep.xiyong.hourUnknown,
  };
}

// ---------------------------------------------------------------------------
// 免费版：每个主题一句倾向 + 一条“命盘里看的是什么”
// ---------------------------------------------------------------------------

// 格局定事业的底色
const CAREER_STYLE = {
  正官: "你适合在有章法的平台里，一步步做到被信任的位置。",
  七杀: "你适合有挑战的位置，开拓、管理、拍板的事最能发挥你。",
  正财: "你适合稳扎稳打的事业，把一件事经营得越来越有数。",
  偏财: "你适合和人、和资源打交道的事业，商业、销售、整合最能发挥你。",
  正印: "你适合靠专业和资历立身的事业，教育、文职、专业资质类最合适。",
  偏印: "你适合需要钻研的事业，技术、研究、冷门专业里容易出彩。",
  食神: "你适合靠手艺和口碑的事业，做内容、做服务、做产品都合适。",
  伤官: "你适合靠创意和表达的事业，设计、写作、自由职业都合适。",
  比肩: "你适合靠自己立起来的事业，专业型个人或独立门户都合适。",
  劫财: "你适合有竞争、讲实力的事业，也适合和人合伙一起闯。",
};

function careerFree(s) {
  const { 官杀: g, 食伤: o } = s.fam;
  const many = (x) => x.level === "多", few = (x) => x.level === "无" || x.level === "少";
  const mod = many(g) && few(o) ? "命盘里约束你的力量多，平台和层级是你的舞台。"
    : many(o) && few(g) ? "命盘里你的产出多，更适合靠作品说话，不必挤在层级里。"
    : many(g) && many(o) ? "规矩和才华都不缺，适合在平台里做需要创意的事。"
    : few(g) && few(o) ? "管束和表达都不多，事业更看你自己选的方向和坚持。"
    : "规矩和才华比较平衡，可以在平台和个人发挥之间找位置。";
  return {
    line: CAREER_STYLE[s.geju.god] + mod,
    sign: `约束你的力量（官杀）${g.level}，你的产出（食伤）${o.level}，格局是${s.geju.name}`,
  };
}

function wealthFree(s) {
  const c = s.fam.财;
  if (c.level === "无") return {
    line: "命盘里财星不明显。钱不是你最先追的东西，收入多半跟着本事和专业来。",
    sign: "四柱的天干和藏干里都没有正财、偏财",
  };
  const kind = c.zheng >= c.pian
    ? "正财为主，收入偏向稳定、踏实挣来。"
    : "偏财为主，机会型的收入多，适合多条腿走路。";
  const pos = c.tou[0] || c.where[0];
  return {
    line: `${kind}财星落在${pos}，传统上对应${POS_MEAN[pos]}。`,
    sign: `财星${c.level}，${c.tou.length ? `透在${c.tou.join("、")}的天干上` : `藏在${c.where.join("、")}的地支里`}`,
  };
}

// 日支（配偶宫）里的十神，传统上看伴侣和相处的样子
export const PALACE = {
  比肩: "伴侣像朋友，相处平等，各有主见",
  劫财: "伴侣有个性、有冲劲，相处时彼此多留空间",
  食神: "伴侣温和好相处，日子过得有滋味",
  伤官: "伴侣聪明有想法、说话直，多沟通会更合拍",
  正财: "伴侣务实顾家，重视过日子",
  偏财: "伴侣大方有活力，生活多姿多彩",
  正官: "伴侣稳重守规矩，有责任感",
  七杀: "伴侣有魄力、有主见，关系里有股张力",
  正印: "伴侣体贴、会照顾人，给你安全感",
  偏印: "伴侣有独特的想法，彼此都需要一点独处空间",
};

function loveFree(s) {
  const st = s.fam[s.spouse];
  return {
    line: `你的配偶宫坐着${showShishen(s.palace.god)}：传统上看，${PALACE[showShishen(s.palace.god)]}。`,
    sign: `日支是“${s.palace.zhi}”；${s.sex}命看${s.spouse === "财" ? "财星" : "官杀"}，命盘里${st.level}`,
  };
}

const PEOPLE_STYLE = {
  比劫: "同辈朋友多，适合结伴做事，合作时先把分工说清楚。",
  印: "长辈、老师缘分好，遇事容易有人指点。",
  食伤: "爱表达、好相处，和晚辈、下属合得来。",
  官杀: "和上级、权威打交道多，靠可靠赢得信任。",
};

function peopleFree(s) {
  const top = ["比劫", "印", "食伤", "官杀"].sort((a, b) => s.fam[b].score - s.fam[a].score)[0];
  return {
    line: PEOPLE_STYLE[top] + (s.helpers.length ? `命盘里还有${s.helpers.join("、")}，难处常有人搭把手。` : ""),
    sign: `四类关系里${FAMILY_PLAIN[top]}最多`,
  };
}

export const THEMES = [
  { key: "career", title: "事业" },
  { key: "wealth", title: "财运" },
  { key: "love", title: "感情" },
  { key: "people", title: "人际" },
];

export function themesFree(rep, sex) {
  // 命盘极端、没有喜用神时，四个主题照样能看（它们按十神多少来，不靠喜用神）
  const s = signals(rep, sex);
  return {
    career: careerFree(s),
    wealth: wealthFree(s),
    love: loveFree(s),
    people: peopleFree(s),
    hourUnknown: s.hourUnknown,
  };
}

// 大运地支和日支（配偶宫）相合、相冲：给大运和感情用
const LIUHE = ["子丑", "寅亥", "卯戌", "辰酉", "巳申", "午未"];
export const heWith = (a, b) => LIUHE.includes(a + b) || LIUHE.includes(b + a);
export const chongWith = (a, b) => Math.abs(ZHI.indexOf(a) - ZHI.indexOf(b)) === 6;

// 一组干支对日主的两个十神（天干、地支本气），分开给：天干管前 5 年，地支管后 5 年
export function gzGods(dayGan, gz) {
  const d = GAN.indexOf(dayGan);
  return [showShishen(shishenOf(d, GAN.indexOf(gz[0]))), showShishen(shishenOf(d, GAN.indexOf(CANGGAN[gz[1]][0])))];
}
export { ganEl, zhiEl };
