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

// 每个主题在一句倾向后面再多说两句：平时会怎么表现、现在就能做的一步
const CAREER_DAY = {
  正官: ["平时你多半是交代的事一定办妥的那个人，别人放心把事交给你。", "可以试试：选规则清楚、晋升看得见的地方，你的稳会被当成本事。"],
  七杀: ["平时越是没人敢接的活，你越容易被推到前面，也越能做出样子。", "可以试试：主动要一块难啃的事来负责，比等安排更能看出你的分量。"],
  正财: ["平时你做事有计划、算得清账，一件事交给你会越做越有数。", "可以试试：给自己定一个三五年的积累目标，慢慢做深一个领域。"],
  偏财: ["平时你认识的人多、消息灵，常能把两头的人和资源接起来。", "可以试试：把你身边的人脉和机会记下来，想想哪一条能做成一件事。"],
  正印: ["平时你学东西扎实，愿意花时间把基础打牢，资历越久越吃香。", "可以试试：考一个对你方向有用的证书，或者进一个口碑好的平台。"],
  偏印: ["平时你对冷门、深的东西更有兴趣，常有别人想不到的角度。", "可以试试：挑一个小众但有人需要的方向钻进去，做到少数人里最懂的那个。"],
  食神: ["平时你做喜欢的事时状态最好，作品和口碑会慢慢替你说话。", "可以试试：把手上的活做成一个能给人看的作品，持续更新。"],
  伤官: ["平时你点子多、敢说，不太愿意按别人的套路做事。", "可以试试：给自己留一个能自由发挥的出口，比如副业、作品集、个人账号。"],
  比肩: ["平时你更信自己，事情交到自己手里才安心。", "可以试试：把你最拿手的一件事做成别人认得出的招牌。"],
  劫财: ["平时你身边有比较、有竞争时，反而更来劲。", "可以试试：找一两个能互相较劲、也能互相帮忙的伙伴一起做。"],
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
    line: "命盘里财星不明显。钱不是你最先追的东西，收入多半跟着本事和专业来。",
    more: ["这不代表缺钱，只是钱很少是你做决定的第一理由，你更在意值不值得、喜不喜欢。",
      "可以试试：把本事做深，再找一个愿意为它付钱的地方，收入会跟着来。"],
    sign: "四柱的天干和藏干里都没有正财、偏财",
  };
  const kind = c.zheng >= c.pian
    ? "正财为主，收入偏向稳定、踏实挣来。"
    : "偏财为主，机会型的收入多，适合多条腿走路。";
  const more = c.zheng >= c.pian
    ? ["平时你花钱有数，更信一分一分攒下来的，心里踏实。", "可以试试：每月先存下固定的一份再花，日子越过越有底。"]
    : ["平时你对机会敏感，也舍得花，钱来得快，有时去得也快。", "可以试试：每笔意外的进账先留一部分不动，给自己攒一个底。"];
  const pos = c.tou[0] || c.where[0];
  return {
    line: `${kind}财星落在${pos}，传统上对应${POS_MEAN[pos]}。`,
    more,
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

// 配偶宫的十神：你在关系里最需要什么、可以怎么做
export const PALACE_NEED = {
  比肩: ["你在关系里最需要被当成平等的人，有商有量。", "可以试试：大事一起定，小事各自做主，彼此都轻松。"],
  劫财: ["你在关系里需要一点自己的空间，太黏反而透不过气。", "可以试试：约好各自的时间和一起的时间，不用每件事都捆在一起。"],
  食神: ["你在关系里最需要舒服、自在，一起吃饭散步就很满足。", "可以试试：把日常的小事过出仪式感，比轰轰烈烈更养感情。"],
  伤官: ["你在关系里需要被听见，想法被认真对待。", "可以试试：有不满时先说感受再说道理，对方更容易接住。"],
  正财: ["你在关系里最需要踏实，一起把日子过稳。", "可以试试：和另一半一起规划钱和生活，安全感会多很多。"],
  偏财: ["你在关系里需要新鲜感和一起玩的乐趣。", "可以试试：隔一阵一起做件没做过的事，关系会一直有活力。"],
  正官: ["你在关系里最需要靠得住，说到做到的人让你安心。", "可以试试：把彼此的期待说清楚，少一些猜，多一些约定。"],
  七杀: ["你在关系里容易被有魄力的人吸引，也需要被保护的感觉。", "可以试试：两个人都强的时候，轮流退一步，关系才不会只剩较劲。"],
  正印: ["你在关系里最需要被照顾、被理解。", "可以试试：也主动照顾一下对方，被需要的感觉对谁都重要。"],
  偏印: ["你在关系里需要被懂，不是所有心事都想说出来。", "可以试试：提前告诉对方，你想安静的时候是什么样，免得被误会成冷淡。"],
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
  比劫: ["你和朋友之间讲义气，朋友有事你会站出来，反过来也一样。", "可以试试：钱和事上的合作先写清楚，交情才能长久。"],
  印: ["你身边常有愿意照顾你、指点你的人，你也容易信任年长的人。", "可以试试：遇到拿不准的事，主动去问一个你敬重的前辈。"],
  食伤: ["你说话有意思，容易让人放松，很多人愿意跟你聊。", "可以试试：多带一带比你晚来的人，你的好人缘会变成好口碑。"],
  官杀: ["你和人相处讲分寸，在长辈、上级面前容易留下可靠的印象。", "可以试试：私下也多和同辈来往，别让关系只剩上下级。"],
};

function peopleFree(s) {
  const top = ["比劫", "印", "食伤", "官杀"].sort((a, b) => s.fam[b].score - s.fam[a].score)[0];
  return {
    line: PEOPLE_STYLE[top] + (s.helpers.length ? `命盘里还有${s.helpers.join("、")}，难处常有人搭把手。` : ""),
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

// ---------------------------------------------------------------------------
// 难的时候：很多人是在不顺的时候来看命盘的，想找一点安慰和方向。
// 这里按格局说“你容易被什么卡住、卡住时先做什么”，按喜用神说“什么能让你缓过来”，
// 再看现在这段大运处在哪。只陪着想，不下结论；不说“你会好起来”这种打包票的话。
// ---------------------------------------------------------------------------
export const STUCK = {
  正官: { stuck: "你通常卡在“怕做错、怕让人失望”。事情出了岔子，你常先怪自己。", ease: "把“一定要做好”换成“先做完”。把担心的事写下来，挑一件今天能做的，做完就算数。" },
  七杀: { stuck: "你通常卡在“必须扛住”。压力再大也不想示弱，累了也不肯停。", ease: "给自己放一天假。能扛不代表要一直扛，找一个信得过的人，把最重的那件事说出来。" },
  正财: { stuck: "你通常卡在“没有把握”。计划被打乱、日子没了秩序时，心里最慌。", ease: "先理顺能掌控的小事：按时睡觉、好好吃饭、收拾一个角落。秩序回来一点，心就稳一点。" },
  偏财: { stuck: "你通常卡在“错过了”。一件事没抓住，会反复想“要是当时……”。", ease: "机会不止这一次。先别急着补救，数一数手上还有的东西，往往比你想的多。" },
  正印: { stuck: "你通常卡在“找不到依靠”。身边的人帮不上忙时，会觉得特别孤单。", ease: "去找一个让你安心的地方或人，哪怕只是回家吃顿饭。心里有了依靠，你会慢慢站起来。" },
  偏印: { stuck: "你通常卡在“想太多”。一件事在脑子里转很多圈，越想越重。", ease: "把念头写到纸上，写完再读一遍。很多担心落到纸上，就没那么大了。" },
  食神: { stuck: "你通常卡在“没意思”。日子少了乐趣，整个人都提不起劲。", ease: "先找回一件小享受：一顿好吃的、一首喜欢的歌、一次慢慢的散步。劲头会从舒服里长回来。" },
  伤官: { stuck: "你通常卡在“不被理解”。想法没人听、被规矩压着时，心里发闷。", ease: "给话找个出口：写下来、画出来，或讲给懂你的人听。说出来了，心里就松一半。" },
  比肩: { stuck: "你通常卡在“什么都自己扛”。不想麻烦别人，一个人撑得很累。", ease: "试着开一次口。求助不是认输，你帮过的人，多半也愿意帮你一次。" },
  劫财: { stuck: "你通常卡在“想赢”。事情没做成、被人比下去时，那股劲没地方放。", ease: "先给那股劲找个去处：运动出一身汗，或者做一件马上能看到结果的事。平静下来，再定下一步。" },
};

// 喜用神对应的“回血”方式：传统五行的意象，落到能做的小事上
export const RESTORE = {
  木: ["去有树、有草的地方走一走", "早点起床，晒晒早上的太阳", "学一点新东西，看一本书", "养一盆植物，看它慢慢长"],
  火: ["晒太阳，或者去运动出一身汗", "和喜欢的人见面，说说话", "把房间弄亮一点，换个暖色的灯", "做一件让自己开心的小事"],
  土: ["把作息拉回规律，按时吃饭睡觉", "自己做一顿饭", "收拾房间，把东西归位", "回到熟悉的地方、见熟悉的人"],
  金: ["扔掉一些用不上的东西", "列一张清单，一件件划掉", "给自己定一个很小的规矩，坚持一周", "去空气清爽、开阔的地方待一会儿"],
  水: ["去水边走走，或者泡个澡", "好好睡一觉，睡够了再想事情", "一个人安静待一会儿，不用解释", "写写日记，把心里的话倒出来"],
};

const WEATHER = ["宜蓄力", "宜稳进", "宜进取"];
const NOW_TEXT = [
  (n) => `你现在走在 ${n}。同样的事要多花些力气，适合打基础、攒实力。做得慢不代表做得不好，现在攒下的本事、身体和人脉，下一段都用得上。`,
  (n) => `你现在走在 ${n}。助力和消耗各占一半。忙不过来时，先守住最要紧的一两件事，其余的可以慢一点。`,
  (n) => `你现在走在 ${n}。这段大环境帮你，眼下卡住多半是一时的，缓过来后值得接着往前走。`,
];

export function comfortFree(rep) {
  const god = rep.geju.god;
  const fav = rep.xiyong.elements;
  // 命盘太极端、没有喜用神时，用日主自己的五行来“回血”
  const els = fav.length ? fav : [rep.me];
  const restore = els.map((e) => ({ element: e, list: RESTORE[e] }));
  const d = rep.nowStep;
  let now = null, next = null;
  if (d && fav.length) {
    const hits = [ganEl(d.gz[0]), zhiEl(d.gz[1])].filter((e) => fav.includes(e)).length;
    const age = d.startAge + 10;
    now = { weather: WEATHER[hits], hits, text: NOW_TEXT[hits](`${d.startAge}–${d.startAge + 9} 岁这段大运`) };
    const n = rep.dayun.find((x) => x.index === d.index + 1);
    if (n) {
      const nh = [ganEl(n.gz[0]), zhiEl(n.gz[1])].filter((e) => fav.includes(e)).length;
      next = { age, weather: WEATHER[nh], better: nh > hits };
    }
  }
  return { ...STUCK[god], restore, fromXiyong: fav.length > 0, now, next };
}

// ---------------------------------------------------------------------------
// 你性格里的 10 种倾向：把十神当成 10 种性格倾向，命盘里哪种多，你就越习惯用那种方式想事、做事。
// 想法参考 peggy-daddy/shishen-skill（MIT 许可）的“十神议事厅”；人设和文字按本站语气重写，不用它的梗和重话。
// 分量按 10 种十神各自算（不归成 5 类）：天干 1 份，地支藏干本气 1 份、中气半份、余气三成；日柱天干是你自己，不算。
// ---------------------------------------------------------------------------
export const GOD_ORDER = ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印"];
// tag：这种倾向的短说法（说习惯，不说“某某样的人”）；says：它常说的一句话；good / over：用得好时、用过头时
export const VOICES = {
  比肩: { tag: "靠自己", says: "我自己来。", good: "独立、有主见，事情交给你很放心", over: "什么都自己扛，累了也不开口" },
  劫财: { tag: "不服输", says: "试试看，不试怎么知道。", good: "行动快、敢争取，认准的事能拼到底", over: "一冲动就花钱、拍板，事后才算账" },
  食神: { tag: "会享受", says: "先吃饱，再说。", good: "松弛、有品味，做喜欢的事时最有灵感", over: "舒服久了不想动，事情一拖再拖" },
  伤官: { tag: "有话直说", says: "我直说了啊。", good: "聪明、敢说，一眼看出问题在哪", over: "话说得太直，伤了人自己还没察觉" },
  正财: { tag: "算得清账", says: "先算算值不值。", good: "务实、有计划，钱和日子都过得有数", over: "太求稳，机会来了也不敢接" },
  偏财: { tag: "人脉广", says: "我问问认识的人。", good: "大方、会来事，总能找到帮得上忙的人", over: "摊子铺得太大，钱和精力跟不上" },
  正官: { tag: "讲分寸", says: "先冷静，按规矩来。", good: "稳重、守信，关键时候让人放心", over: "太在意规矩和别人的评价，活得有点累" },
  七杀: { tag: "敢拍板", says: "想好了就去做。", good: "果断、扛得住，越急越能稳住场面", over: "对自己和别人都要求太狠，不给人喘气的空间" },
  正印: { tag: "会照顾人", says: "先照顾好自己。", good: "温暖、包容，身边的人愿意靠近你", over: "总等别人推一把，自己迟迟不动" },
  偏印: { tag: "爱琢磨", says: "换个角度看看。", good: "悟性高、想得深，常有别人想不到的角度", over: "想得多、做得少，一个人越想越绕" },
};
// 分四档，叫法和全站讲十神多少一致：多（≥ 2 份）、适中（1–2 份）、少（不到 1 份）、无（命盘里没有）
export const VOLUME = ["无", "少", "适中", "多"];
export function godVoices(rep) {
  const score = Object.fromEntries(GOD_ORDER.map((g) => [g, 0]));
  for (const t of rep.table) {
    if (t.unknown) continue;
    if (t.key !== "day") score[t.shishen] += 1;
    t.cangShishen.forEach((n, i) => { score[n] += [1, 0.5, 0.3][i]; });
  }
  return GOD_ORDER.map((g) => {
    const v = score[g];
    const level = v === 0 ? 0 : v < 1 ? 1 : v < 2 ? 2 : 3;
    return { god: g, score: v, level, volume: VOLUME[level], ...VOICES[g] };
  }).sort((a, b) => b.score - a.score || GOD_ORDER.indexOf(a.god) - GOD_ORDER.indexOf(b.god));
}

// 遇到难事可以选的几种：标题公开（页面上要列出来让人选），每种难事下的话在服务器上（paid/themes-full.js）。
// 按年龄段给：不满 18 岁不谈换工作、感情；60 岁以上不谈求职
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
