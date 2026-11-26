import { GAN, ZHI, CANGGAN, shishenOf } from "./bazi-core.js";
import { ganEl, zhiEl, SHENG, KE, ELEMENTS, CANG_WEIGHTS, showShishen } from "./report.js";

export const FAMILY_OF = {
  比肩: "比劫", 劫财: "比劫", 食神: "食伤", 伤官: "食伤", 正财: "财", 偏财: "财",
  正官: "官杀", 七杀: "官杀", 正印: "印", 偏印: "印",
};
export const FAMILY_PLAIN = {
  比劫: "同类（比劫）", 食伤: "你的产出（食伤）", 财: "财星", 官杀: "约束你的力量（官杀）", 印: "照顾你的力量（印）",
};
const POS = { year: "年柱", month: "月柱", day: "日支", hour: "时柱" };
const ZHENG_SIDE = ["正财", "正官", "正印", "食神", "比肩"];
export const POS_MEAN = { 年柱: "早年和家里", 月柱: "工作和收入", 日支: "你自己和伴侣", 时柱: "中年以后和晚辈" };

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
    if (ZHENG_SIDE.includes(name)) f.zheng += w; else f.pian += w;
    if (isStem && !f.tou.includes(pos)) f.tou.push(pos);
    if (!f.where.includes(pos)) f.where.push(pos);
  };
  for (const t of rep.table) {
    if (t.unknown) continue;
    if (t.key !== "day") add(t.shishen, 1, POS[t.key], true);
    t.cangShishen.forEach((n, i) => add(n, CANG_WEIGHTS[i], POS[t.key], false));
  }
  for (const [f, v] of Object.entries(out)) {
    v.el = EL[f];
    v.fav = fav.includes(EL[f]);
    v.level = v.score === 0 ? "无" : v.score < 1 ? "少" : v.score < 3 ? "适中" : "多";
  }
  return out;
}

export const spouseFamily = (sex) => (sex === "男" ? "财" : "官杀");

export function signals(rep, sex) {
  const fam = familyStrength(rep);
  const day = rep.table.find((t) => t.key === "day");
  const allSha = rep.table.flatMap((t) => t.shenshaAll || t.shensha || []);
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
  劫财: "你适合讲输赢、讲实力的事业，也适合和人合伙一起闯。",
};

const CAREER_DAY = {
  正官: ["平时你多半是交代的事一定办妥的那个人，别人放心把事交给你。"],
  七杀: ["平时越是没人敢接的活，你越容易被放到前面，也越能做出样子。"],
  正财: ["平时你做事有计划、算得清账，一件事交给你会越做越有数。"],
  偏财: ["平时你认识的人多、消息灵，常能把两头的人和资源接起来。"],
  正印: ["平时你学东西扎实，愿意花时间把基础打牢，资历越久，越受看重。"],
  偏印: ["平时你对冷门、深的东西更有兴趣，常有别人想不到的角度。"],
  食神: ["平时你做喜欢的事时状态最好，作品和口碑会慢慢替你说话。"],
  伤官: ["平时你点子多、敢说，不太愿意按别人的套路做事。"],
  比肩: ["平时你更信自己，事情交到自己手里才安心。"],
  劫财: ["平时你身边有比较、有对手时，反而更来劲。"],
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
    more: CAREER_DAY[s.geju.god],
    sign: `约束你的力量（官杀）${g.level}，你的产出（食伤）${o.level}，格局是${s.geju.name}`,
  };
}

function wealthFree(s) {
  const c = s.fam.财;
  if (c.level === "无") return {
    line: "命盘里财星不明显。财富不是你最先追求的东西，收入多半跟着本事和专业来。",
    more: ["这不代表财务紧张，只是财富很少是你做决定的第一理由，你更在意值不值得、喜不喜欢。"],
    sign: "四柱的天干和藏干里都没有正财、偏财",
  };
  const kind = c.zheng >= c.pian
    ? "正财为主，收入偏向稳定、踏实得来。"
    : "偏财为主，机会型的收入多，适合多条腿走路。";
  const more = c.zheng >= c.pian
    ? ["平时你花费有数，更信一分一分积累下来的，心里踏实。"]
    : ["平时你对机会敏感，也舍得花，财富来得快，有时去得也快。"];
  const pos = c.tou[0] || c.where[0];
  return {
    line: `${kind}财星落在${pos}，传统上对应${POS_MEAN[pos]}。`,
    more,
    sign: `财星${c.level}，${c.tou.length ? `透在${c.tou.join("、")}的天干上` : `藏在${c.where.join("、")}的地支里`}`,
  };
}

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

export const PALACE_NEED = {
  比肩: ["你在关系里最需要被当成平等的人，有商有量。"],
  劫财: ["你在关系里需要一点自己的空间，太黏反而不自在。"],
  食神: ["你在关系里最需要舒服、自在，一起吃饭散步就很满足。"],
  伤官: ["你在关系里需要被听见，想法被认真对待。"],
  正财: ["你在关系里最需要踏实，一起把日子过稳。"],
  偏财: ["你在关系里需要新鲜感和一起玩的乐趣。"],
  正官: ["你在关系里最需要靠得住，说到做到的人让你安心。"],
  七杀: ["你在关系里容易被有魄力的人吸引，也需要被保护的感觉。"],
  正印: ["你在关系里最需要被照顾、被理解。"],
  偏印: ["你在关系里需要被懂，不是所有心事都想说出来。"],
};

function loveFree(s) {
  const st = s.fam[s.spouse];
  return {
    line: `你的配偶宫坐着${showShishen(s.palace.god)}：传统上看，${PALACE[showShishen(s.palace.god)]}。`,
    more: PALACE_NEED[showShishen(s.palace.god)],
    sign: `日支是“${s.palace.zhi}”；${s.sex}命看${s.spouse === "财" ? "财星" : "官杀"}，命盘里${st.level}`,
  };
}

const PEOPLE_STYLE = {
  比劫: "同辈朋友多，适合结伴做事，合作时先把分工说清楚。",
  印: "长辈、老师缘分好，遇事容易有人指点。",
  食伤: "爱表达、好相处，和晚辈、下属合得来。",
  官杀: "和上级、权威打交道多，靠可靠赢得信任。",
};

const PEOPLE_DAY = {
  比劫: ["你和朋友之间讲义气，朋友有事你会站出来，反过来也一样。"],
  印: ["你身边常有愿意照顾你、指点你的人，你也容易信任年长的人。"],
  食伤: ["你说话有意思，容易让人放松，很多人愿意跟你聊。"],
  官杀: ["你和人相处讲分寸，在长辈、上级面前容易留下可靠的印象。"],
};

function peopleFree(s) {
  const top = ["比劫", "印", "食伤", "官杀"].sort((a, b) => s.fam[b].score - s.fam[a].score)[0];
  return {
    line: PEOPLE_STYLE[top] + (s.helpers.length ? `命盘里还有${s.helpers.join("、")}，难处常有人帮忙。` : ""),
    more: PEOPLE_DAY[top],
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
  const s = signals(rep, sex);
  return {
    career: careerFree(s),
    wealth: wealthFree(s),
    love: loveFree(s),
    people: peopleFree(s),
    hourUnknown: s.hourUnknown,
  };
}

export const STUCK = {
  正官: { stuck: "你通常卡在“怕做错、怕让人失望”。事情出了岔子，你常先怪自己。", ease: "把“一定要做好”换成“先做完”。把担心的事写下来，挑一件今天能做的，做完就算数。" },
  七杀: { stuck: "你通常卡在“不能停”。压力再大也不想示弱，累了也很少停下来。", ease: "给自己放一天假。担得住不代表要一直担着，找一个信得过的人，把最重的那件事说出来。" },
  正财: { stuck: "你通常卡在“没有把握”。计划被打乱、日子没了秩序时，心里最慌。", ease: "先理顺能掌控的小事：按时睡觉、好好吃饭、收拾一个角落。秩序回来一点，心就稳一点。" },
  偏财: { stuck: "你通常卡在“错过了”。一件事没抓住，会反复想“要是当时……”。", ease: "机会不止这一次。先别急着补救，数一数手上还有的东西，往往比你想的多。" },
  正印: { stuck: "你通常卡在“找不到依靠”。身边的人帮不上忙时，会觉得特别孤单。", ease: "去找一个让你安心的地方或人，哪怕只是回家吃顿饭。心里有了依靠，再想下一步。" },
  偏印: { stuck: "你通常卡在“想太多”。一件事在脑子里转很多圈，越想越重。", ease: "把念头写到纸上，写完再读一遍。很多担心落到纸上，就没那么大了。" },
  食神: { stuck: "你通常卡在“没意思”。日子少了乐趣，整个人都提不起劲。", ease: "先找回一件小享受：一顿好吃的、一首喜欢的歌、一次慢慢的散步。先让自己舒服一点，再做别的。" },
  伤官: { stuck: "你通常卡在“不被理解”。想法没人听、规矩又多的时候，心里不痛快。", ease: "把想说的写下来、画出来，或讲给懂你的人听。先说出来，再看怎么办。" },
  比肩: { stuck: "你通常卡在“什么都自己来”。不想麻烦别人，一个人撑得很累。", ease: "试着开一次口。求助不是认输，你帮过的人，多半也愿意帮你一次。" },
  劫财: { stuck: "你通常卡在“想赢”。事情没做成、被人比下去时，那股劲没地方放。", ease: "先给那股劲找个去处：运动出一身汗，或者做一件马上能看到结果的事。平静下来，再定下一步。" },
};

export const RESTORE = {
  木: ["去有树、有草的地方走一走", "早点起床，晒晒早上的太阳", "学一点新东西，看一本书", "养一盆植物，看它慢慢长"],
  火: ["晒太阳，或者去运动出一身汗", "和喜欢的人见面，说说话", "把房间弄亮一点，换个暖色的灯", "做一件让自己开心的小事"],
  土: ["把作息调回规律，按时吃饭睡觉", "自己做一顿饭", "收拾房间，把东西归位", "回到熟悉的地方、见熟悉的人"],
  金: ["扔掉一些用不上的东西", "列一张清单，一件件划掉", "给自己定一个很小的规矩，坚持一周", "去空气清爽、开阔的地方待一会儿"],
  水: ["去水边走走，或者泡个澡", "好好睡一觉，睡够了再想事情", "一个人安静待一会儿，不用解释", "写写日记，把心里的话写下来"],
};

export function comfortFree(rep) {
  const god = rep.geju.god;
  const fav = rep.xiyong.elements;
  const els = fav.length ? fav : [rep.me];
  const restore = els.map((e) => ({ element: e, list: RESTORE[e] }));
  return { ...STUCK[god], restore, fromXiyong: fav.length > 0 };
}

export const GOD_ORDER = ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印"];
export const VOICES = {
  比肩: { tag: "靠自己", good: "独立、有主见，事情交给你很放心", over: "事情都自己做，忙不过来也很少找人帮" },
  劫财: { tag: "不服输", good: "行动快、敢开口，认准的事能拼到底", over: "想到就花、就定，账放到后面再算" },
  食神: { tag: "会享受", good: "松弛、有品味，做喜欢的事时最有灵感", over: "舒服的时候多，要紧的事往后放" },
  伤官: { tag: "有话直说", good: "聪明、敢说，一眼看出问题在哪", over: "话说得直，对方听着重，自己不一定知道" },
  正财: { tag: "算得清账", good: "务实、有计划，财富和日子都过得有数", over: "求稳，新的机会来了先放一放" },
  偏财: { tag: "人脉广", good: "大方、会来事，总能找到帮得上忙的人", over: "同时铺开的事多，资金和精力分得散" },
  正官: { tag: "讲分寸", good: "稳重、守信，关键时候让人放心", over: "规矩和别人的看法放得重，自己的想法往后放" },
  七杀: { tag: "敢拍板", good: "果断、担得住，越急越能稳住场面", over: "对自己和别人要求都高，节奏一直很紧" },
  正印: { tag: "会照顾人", good: "温暖、包容，身边的人愿意靠近你", over: "习惯等身边的人帮着安排，自己动得晚" },
  偏印: { tag: "爱琢磨", good: "悟性高、想得深，常有别人想不到的角度", over: "想得多、做得少，常常一个人想很久" },
};
export const VOLUME = ["无", "少", "适中", "多"];
export function godVoices(rep) {
  const score = Object.fromEntries(GOD_ORDER.map((g) => [g, 0]));
  for (const t of rep.table) {
    if (t.unknown) continue;
    if (t.key !== "day") score[t.shishen] += 1;
    t.cangShishen.forEach((n, i) => { score[n] += CANG_WEIGHTS[i]; });
  }
  return GOD_ORDER.map((g) => {
    const v = score[g];
    const level = v === 0 ? 0 : v < 1 ? 1 : v < 2 ? 2 : 3;
    return { god: g, score: v, level, volume: VOLUME[level], ...VOICES[g] };
  }).sort((a, b) => b.score - a.score || GOD_ORDER.indexOf(a.god) - GOD_ORDER.indexOf(b.god));
}

export const SCENE_ASK = {
  job: "想换工作，又怕换错", love: "感情卡住了", money: "手头紧，心里慌", family: "和家里人闹别扭",
  tired: "什么都不想做，提不起劲", study: "学习压力大，不想学", friends: "和朋友闹别扭", idle: "闲下来，不知道做点什么",
};
export const SCENE_KEYS = {
  kid: ["study", "friends", "family", "tired"],
  adult: ["job", "love", "money", "family", "tired"],
  old: ["idle", "money", "family", "tired"],
};
export const ageBand = (birthYear, currentYear) => { const a = currentYear - birthYear; return a < 18 ? "kid" : a >= 60 ? "old" : "adult"; };

const LIUHE = ["子丑", "寅亥", "卯戌", "辰酉", "巳申", "午未"];
export const heWith = (a, b) => LIUHE.includes(a + b) || LIUHE.includes(b + a);
export const chongWith = (a, b) => Math.abs(ZHI.indexOf(a) - ZHI.indexOf(b)) === 6;

export function gzGods(dayGan, gz) {
  const d = GAN.indexOf(dayGan);
  return [showShishen(shishenOf(d, GAN.indexOf(gz[0]))), showShishen(shishenOf(d, GAN.indexOf(CANGGAN[gz[1]][0])))];
}
export { ganEl, zhiEl };
