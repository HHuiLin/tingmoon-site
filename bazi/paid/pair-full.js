// 合盘的详细解读（付费）：只在服务器上运行，不会发到网站上。
// 两个人四柱一项一项对比，说清“谁是谁、谁照顾谁”，再加神煞里的缘分记号和近期（上周、本周、下周）的相处。
// 入口：functions/api/pair/[[path]].js 检查权限后调用 pairDetail。

import { GAN, ZHI, CANGGAN, shishenOf, dayNumber, liunianGz } from "../engine/bazi-core.js";
import { ganEl, zhiEl, SHENG, KE, showShishen } from "../engine/report.js";
import { godVoices, heWith, chongWith, GOD_ORDER } from "../engine/themes.js";
import { shenshaAll } from "../engine/shensha.js";
import { pairMatch, dayRelation, yongshenComplement } from "../engine/pair.js";
import { firstSay } from "./peek.js";
import { contentEntry } from "./content/index.js";

// 合盘素材（paid/content/pair-*.json）里的 {X}{Y}、{A}{B} 换成“你”和“TA”，TA 和汉字之间补空格。
// 没审定的条目取不到（本机预览除外，meta.preview），调用处就退回原来的文字，所以第一期审定前线上不变。
const pairWords = (body, first, second) => gap(body.replace(/\{[XA]\}/g, first).replace(/\{[YB]\}/g, second));
const pairEntry = (id, meta) => contentEntry(id, { preview: Boolean(meta && meta.preview) });
// 同一节里两段话收尾的是同一句（比如两个人的日支一样，建议一样）时，后面的不再重复
function dedupe(paras) {
  const seen = new Set();
  return paras.map((p) => (p.match(/[^。]+。?/g) || []).filter((s) => {
    const k = s.trim();
    if (k.length >= 8 && seen.has(k)) return false;
    seen.add(k);
    return true;
  }).join("")).filter(Boolean);
}
// 相处场景的两个小标题，按关系各两个，和素材里 pair.scene.<关系>.<搭配>.<1|2> 对应
const SCENE_TITLE = {
  lover: ["有分歧之后", "共同的资金和花费", "各自的空间和家务", "见家人和以后的安排"],
  family: ["家里的事谁拿主意", "照顾和起居的分工", "有不同意见之后", "长大或变老之后"],
  friend: ["约见和不约见", "意见不同时", "帮忙和借用资金", "一方忙起来或换了地方"],
  work: ["分工和功劳", "反馈怎么给", "汇报和决定权", "项目结束之后"],
};

// 年柱纳音：六十甲子两两一组，共 30 个名字
const NAYIN = ["海中金", "炉中火", "大林木", "路旁土", "剑锋金", "山头火", "涧下水", "城头土", "白蜡金", "杨柳木",
  "井泉水", "屋上土", "霹雳火", "松柏木", "长流水", "沙中金", "山下火", "平地木", "壁上土", "金箔金",
  "覆灯火", "天河水", "大驿土", "钗钏金", "桑柘木", "大溪水", "沙中土", "天上火", "石榴木", "大海水"];
export function nayinOf(gan, zhi) {
  for (let i = 0; i < 60; i++) if (GAN[i % 10] === gan && ZHI[i % 12] === zhi) return NAYIN[Math.floor(i / 2)];
  return "";
}
const ZODIAC = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];
const STEM_PICTURE = { 甲: "参天大树", 乙: "花草藤蔓", 丙: "当空的太阳", 丁: "灯火星光", 戊: "高山城墙", 己: "田园沃土", 庚: "刀剑矿石", 辛: "珠玉首饰", 壬: "江河大海", 癸: "雨露霜雪" };

const G_HE = { 甲己: "土", 乙庚: "金", 丙辛: "水", 丁壬: "木", 戊癸: "火" };
const G_CHONG = ["甲庚", "乙辛", "丙壬", "丁癸"];
const Z_HE = { 子丑: "土", 寅亥: "木", 卯戌: "火", 辰酉: "金", 巳申: "水", 午未: "土" };
const Z_CHONG = ["子午", "丑未", "寅申", "卯酉", "辰戌", "巳亥"];
const Z_HAI = ["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"];
const Z_PO = ["子酉", "卯午", "辰丑", "未戌", "寅亥", "巳申"];
const Z_XING = ["寅巳", "巳申", "寅申", "丑戌", "戌未", "丑未", "子卯"];
const Z_ZIXING = "辰午酉亥";
const SANHE = ["申子辰", "寅午戌", "巳酉丑", "亥卯未"];
const has2 = (list, a, b) => list.includes(a + b) || list.includes(b + a);
const keyOf = (obj, a, b) => Object.keys(obj).find((k) => k === a + b || k === b + a);

// 两个天干：合 > 冲 > 同 > 生 > 管。dir：ab 是你这边对 TA 那边，ba 反过来
export function ganRel(a, b) {
  const m = keyOf(G_HE, a, b);
  if (m) return { kind: "合", name: `${m}相合，合化${G_HE[m]}`, dir: null };
  if (has2(G_CHONG, a, b)) return { kind: "冲", name: `${a}${b}相冲`, dir: null };
  const ea = ganEl(a), eb = ganEl(b);
  if (a === b) return { kind: "同", name: `都是${a}`, dir: null };
  if (ea === eb) return { kind: "同", name: `同是${ea}，一阴一阳`, dir: null };
  if (SHENG[ea] === eb) return { kind: "生", name: `${a}${ea}生${b}${eb}`, dir: "ab" };
  if (SHENG[eb] === ea) return { kind: "生", name: `${b}${eb}生${a}${ea}`, dir: "ba" };
  if (KE[ea] === eb) return { kind: "管", name: `${a}${ea}管着${b}${eb}`, dir: "ab" };
  return { kind: "管", name: `${b}${eb}管着${a}${ea}`, dir: "ba" };
}
// 两个地支：同 > 合 > 冲 > 半合 > 刑 > 害 > 破 > 生 > 管；kinds 把所有碰上的都列出来
export function zhiRel(a, b) {
  const kinds = [];
  const m = keyOf(Z_HE, a, b);
  if (a === b) kinds.push({ kind: "同", name: `都是${a}` });
  if (m) kinds.push({ kind: "合", name: `${m}相合，合化${Z_HE[m]}` });
  if (has2(Z_CHONG, a, b)) kinds.push({ kind: "冲", name: `${[a, b].sort((x, y) => ZHI.indexOf(x) - ZHI.indexOf(y)).join("")}相冲` });
  const san = SANHE.find((g) => a !== b && g.includes(a) && g.includes(b));
  if (san && !m) kinds.push({ kind: "半合", name: `${a}${b}同属${san}三合局` });
  if (has2(Z_XING, a, b) && a !== b) kinds.push({ kind: "刑", name: `${a}${b}相刑` });
  if (a === b && Z_ZIXING.includes(a)) kinds.push({ kind: "刑", name: `${a}${b}自刑` });
  if (has2(Z_HAI, a, b)) kinds.push({ kind: "害", name: `${a}${b}相害` });
  if (has2(Z_PO, a, b)) kinds.push({ kind: "破", name: `${a}${b}相破` });
  const ea = zhiEl(a), eb = zhiEl(b);
  let dir = null;
  const strong = kinds.some((k) => ["同", "合", "冲", "半合", "刑", "害", "破"].includes(k.kind));
  if (!strong) {
    if (ea === eb) kinds.push({ kind: "同", name: `同是${ea}` });
    else if (SHENG[ea] === eb) { dir = "ab"; kinds.push({ kind: "生", name: `${a}${ea}生${b}${eb}` }); }
    else if (SHENG[eb] === ea) { dir = "ba"; kinds.push({ kind: "生", name: `${b}${eb}生${a}${ea}` }); }
    else if (KE[ea] === eb) { dir = "ab"; kinds.push({ kind: "管", name: `${a}${ea}管着${b}${eb}` }); }
    else { dir = "ba"; kinds.push({ kind: "管", name: `${b}${eb}管着${a}${ea}` }); }
  }
  const order = ["同", "合", "冲", "半合", "刑", "害", "破", "生", "管"];
  kinds.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
  return { ...kinds[0], dir, kinds };
}

// 各项占比取整数，加起来正好 100（最大余数法）
function percents(map) {
  const keys = Object.keys(map), total = keys.reduce((s, k) => s + map[k], 0) || 1;
  const raw = (k) => (map[k] / total) * 100;
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor(raw(k))]));
  let left = 100 - Object.values(out).reduce((a, b) => a + b, 0);
  [...keys].sort((x, y) => (raw(y) % 1) - (raw(x) % 1)).forEach((k) => { if (left > 0) { out[k] += 1; left -= 1; } });
  return out;
}
const tagsOf = (map) => {
  const v = Object.values(map), hi = Math.max(...v), lo = Math.min(...v);
  return Object.fromEntries(Object.entries(map).map(([k, x]) => [k, hi === lo ? "" : x === hi ? "最强" : x === lo ? "最弱" : ""]));
};

// “TA 是你的某某”时，TA 带给你的感觉。说的是相处里的体会，不是性格好坏
// 写成“在 X 身边，Y 容易……”的后半句，两个方向都能用
const GOD_FEEL = {
  比肩: "把对方当成并肩的同伴",
  劫财: "想和对方一起闯，也都想自己带头",
  食神: "把心里话说出来",
  伤官: "把真话说出来，也会挑毛病",
  正财: "把对方放在心上",
  偏财: "想带对方出去看看",
  正官: "想在对方面前做好",
  七杀: "紧张，也想认真做",
  正印: "觉得被照顾",
  偏印: "想得很深，有时猜不透对方",
};
const isStrong = (rep) => /强/.test(rep.xiyong.verdict), isWeak = (rep) => /弱/.test(rep.xiyong.verdict);

// 日支（日常相处）、其余三柱（各看一方面），按碰上的关系各说一句
const DAYZHI_TEXT = {
  合: "你们的日支相合，过日子的节奏容易合拍，相处久了会越来越有默契。",
  冲: "你们的日支相冲，作息、习惯和处理事情的节奏差别大，也能互相带动。",
  半合: "你们的日支同属一个三合局，像有个共同的方向，遇到事常常想到一块去。",
  刑: "你们的日支相刑，相处久了会有些磨人的地方，话说重了容易伤到对方，说话的方式要多留意。",
  害: "你们的日支相害，表面上没事，心里容易悄悄在意对方的小举动，有话早点说出来比较好。",
  破: "你们的日支相破，安排好的事容易被小变动打乱，相处里需要多一点弹性。",
  同: "你们的日支五行相同，生活习惯和脾气很像，懂彼此，也会有一样的盲处。",
  生: "你们的日支之间是互相养着的关系，没有明显的合与冲，日常相处平稳，感觉主要看性格。",
  管: "你们的日支之间没有明显的合与冲，日常相处平稳，感觉主要看性格；偶尔有一方更想定规矩。",
};
const PILLAR_NAME = { year: "年柱", month: "月柱", hour: "时柱" };
// 不先写摩擦，也不用“容易”。说的是这一柱上的情形，后面再接一件可以做的事。
const KIND_PHRASE = {
  合: "节奏靠近", 冲: "节奏差得开", 半合: "方向靠近", 刑: "说话要多留分寸", 害: "有些话不会当场说",
  破: "安排会被小变动改到", 同: "习惯靠近",
};
function phrase(r) {
  if (r.kind === "生") return r.dir === "ab" ? "你这边托着 TA 更多" : "TA 这边托着你更多";
  if (r.kind === "管") return r.dir === "ab" ? "你更常定方向" : "TA 更常定方向";
  return KIND_PHRASE[r.kind];
}
const OPEN_HEAD = { year: "家里的做法", month: "做事和花费", hour: "以后怎么过" };
const OPEN_ACT = {
  year: {
    冲: "可以先说你家的习惯，再听 TA 的。", 刑: "可以一句一句说，你一句，再听 TA 一句。", 害: "可以先把没说的那一件说出来。", 破: "安排变了，可以当天说。",
    合: "可以先说一件家里带来的习惯，再问 TA 的。", 半合: "可以先说一件家里带来的习惯，再问 TA 的。", 同: "可以这回你先让一步，下回 TA 先让。",
  },
  month: {
    冲: "可以先写下你的做法，再看 TA 的。", 刑: "可以先停一下，再问 TA 卡在哪。", 害: "可以把没说的那一件说出来。", 破: "计划变了，可以当天改。",
    合: "可以说你的做法，再确认 TA 的。", 半合: "可以说你的做法，再确认 TA 的。", 同: "看法靠近的时候，可以再找一个不同的人看一遍。",
  },
  hour: {
    冲: "可以说出你的打算，再听 TA 的，先不定死。", 刑: "可以先说以后想怎么过，留时间让 TA 回。", 害: "可以把没说的打算说出来。", 破: "打算变了，可以当天说。",
    合: "可以说出你的打算，再问 TA 的打算。", 半合: "可以说出你的打算，再问 TA 的打算。", 同: "打算靠近的时候，可以再问一个外面的人。",
  },
};
function openLine(key, rel) {
  let act = OPEN_ACT[key][rel.kind];
  if (rel.kind === "生") act = rel.dir === "ab"
    ? (key === "hour" ? "可以说你愿意托到哪一步，再问 TA 想自己定哪一步。" : key === "month" ? "可以说清托到哪一步，超出了就说。" : "做了可以说一声，再问 TA 要不要。")
    : (key === "hour" ? "可以对 TA 说出想自己定的那一件。" : key === "month" ? "用上之后，可以问 TA 还要不要继续。" : "可以收下，这周反过来做一件。");
  if (rel.kind === "管") act = rel.dir === "ab"
    ? (key === "month" ? "可以先听 TA 的做法，再定。" : "可以先问 TA 一句，再定。")
    : "想要的，可以直接对 TA 说。";
  return `${OPEN_HEAD[key]}，${phrase(rel)}。${act}`;
}

// 合得来、容易卡住：免费版是一句事实。后面这一句只写两边各自做什么，不把事实再说一遍。
const GOOD_MORE = {
  lover: [
    ["日主相合", "你先说想靠近的那句，再听 TA 接不接。"],
    ["日支相合", "小事谁顺手谁做。你说你的习惯，再问 TA 哪一件想自己来。"],
    ["两个人都容易觉得被补上了", "你缺的交给 TA，TA 缺的你来。别抢同一件事。"],
    ["你容易觉得踏实", "你把谢谢说出来，再问 TA 需不需要你。"],
    ["容易觉得踏实", "TA 需要的，你来做。你事情多了也要说。"],
    ["你容易安心", "这周问一句 TA 事情多不多。"],
    ["TA 容易安心", "留一件具体的事，让 TA 来照顾你。"],
    ["TA 会先说一个方向", "你想慢，就直接说。"],
    ["你可以先说一个方向", "你说方向之前，可以先问 TA 要不要。"],
    ["日主同是", "定下来之前，你和 TA 各问一个想法不同的人。"],
    ["想到一块去", "你发现两个人停在同一件事上，可以说出来。"],
    ["互相提醒", "你先说你的角度，再问 TA 会怎么做。"],
    ["", "你做一步，也给 TA 留一步。"],
  ],
  friend: [
    ["日主相合", "见面时你先起话头，下半句留给 TA。"],
    ["日支相合", "你说你的空档，再问 TA 的空档。"],
    ["两个人都容易觉得被补上了", "你先问 TA 会怎么做。TA 也可以问你。"],
    ["你容易觉得踏实", "你用上了就说一声，再问 TA 需不需要你。"],
    ["容易觉得踏实", "TA 来找你时你在。你自己的事也要说。"],
    ["你容易安心", "你问一句 TA 最近怎么样。"],
    ["TA 容易安心", "TA 说完，你也说一件你自己的事。"],
    ["TA 会先说一个方向", "你想慢，就说想慢。"],
    ["你可以先说一个方向", "你说方向之前，可以先问 TA 卡在哪。"],
    ["日主同是", "重要的决定，你和 TA 各问一个想法不同的朋友。"],
    ["想到一块去", "你发现两个人停在同一件事上，可以换个地方再谈。"],
    ["互相提醒", "你说你的看法，再问 TA 的看法。"],
    ["", "你先做一点，位置留给 TA。"],
  ],
  family: [
    ["日主相合", "有不同意见，你先说，再问 TA。别猜。"],
    ["日支相合", "你说你的节奏，留一块按 TA 的习惯来。"],
    ["两个人都容易觉得被补上了", "你做你擅长的，TA 做 TA 擅长的。"],
    ["你容易觉得踏实", "你收下，再做一件 TA 需要的事。"],
    ["容易觉得踏实", "你做的时候说出来。事情多了也说。"],
    ["你容易安心", "这周问 TA 要不要歇一下。"],
    ["TA 容易安心", "你说一件自己想被接住的事。"],
    ["TA 会先说一个方向", "你想慢，当时就说。"],
    ["你可以先说一个方向", "你提要求前，先问 TA 的想法。"],
    ["日主同是", "你去说给一个人听，也让 TA 去说给另一个人听。"],
    ["想到一块去", "你先说事情多了，也让 TA 可以说。"],
    ["互相提醒", "你说你的看法，再听 TA 的。"],
    ["", "你做的和 TA 做的，都算数。"],
  ],
  work: [
    ["日主相合", "你写下你负责的，问 TA 哪一句要改。"],
    ["日支相合", "你说你的做法，再确认 TA 的做法。"],
    ["两个人都容易觉得被补上了", "你做不好的交给 TA，TA 做不好的你接。"],
    ["你容易觉得踏实", "你用上之后，问 TA 要不要你补回去。"],
    ["容易觉得踏实", "你先说清补到哪一步。超出了就说。"],
    ["你容易安心", "你往下做之前，看一眼 TA 还卡不卡。"],
    ["TA 容易安心", "你留一步，让 TA 自己定。"],
    ["TA 会先说一个方向", "你要慢，就说这次先到这里。"],
    ["你可以先说一个方向", "你定方向前，先听 TA 的做法。"],
    ["日主同是", "重要决定，你和 TA 各问一个不同岗位的人。"],
    ["想到一块去", "你先写你的方案，再让 TA 写一个不同的。"],
    ["互相提醒", "你说完，点名让 TA 说。"],
    ["", "你写下你负责的，TA 写下 TA 负责的。"],
  ],
};
const RUB_MORE = {
  lover: [
    [["你要少靠", "TA 要少靠"], "你说出你要少靠的那一件，也问 TA 的那一件。"],
    ["TA 这边会先想一想", "你先问 TA 在想的是哪一件，再看能不能换个做法。"],
    ["TA 常先动手", "你先问 TA 想做哪一件，其余的你来。"],
    ["先落到 TA 这里", "你问 TA 是哪一件先落到这边，这周你来做一次。"],
    ["TA 要少靠", "你问 TA 要少靠的是哪一件，再一起换一种做法。"],
    ["日支相冲", "你说清让的是哪一件。TA 也说 TA 让的是哪一件。"],
    ["你这边会先想一想", "你说出在想的那一件，再问 TA 能不能换个做法。"],
    ["你常先动手", "你先停一下，问 TA 这件谁来做。"],
    ["先落到你这里", "你说出先落到你这里的那一件，这周让 TA 做一次。"],
    ["要少靠", "你说出要少靠的那一件，问 TA 能不能换一种做法。"],
    ["日支相同", "这周你先开口，下周 TA 先开口。"],
    ["你会想把节奏放慢", "你想慢，当时就对 TA 说。"],
    ["TA 会想把节奏放慢", "TA 想慢时，你先问要不要停。"],
    ["TA 照顾得多", "TA 事情多了要说。你这周反过来做一件事。"],
    ["你照顾得多", "你事情多了要说。让 TA 这周反过来做一件事。"],
    ["停在同一个地方", "你去问一个人，也让 TA 去问另一个人。"],
    ["一起这样", "你说出自己用过头了，再问 TA 是不是也到了。"],
    ["不习惯说开", "你当天说出不同的那句，再问 TA 卡在哪。"],
    ["", "你觉得不对劲就说，再问 TA 是不是也觉得不对劲。"],
  ],
  friend: [
    [["你要少靠", "TA 要少靠"], "你说出你要少靠的那一件，也问 TA 的那一件。"],
    ["TA 这边会先想一想", "你问 TA 在想的是哪一件，再说你的看法。"],
    ["TA 常先动手", "你说你想做哪一件，其余的让 TA 来。"],
    ["先落到 TA 这里", "你问 TA 是哪一件先落到这边，能接手就接一下。"],
    ["TA 要少靠", "你问 TA 要少靠的是哪一件，看能不能换个做法。"],
    ["日支相冲", "你说你的看法，TA 说 TA 的。不用分胜负。"],
    ["你这边会先想一想", "你说出在想的那一件，问 TA 怎么看。"],
    ["你常先动手", "你先问 TA 想不想做，再决定谁来。"],
    ["先落到你这里", "你说出先落到你这里的那一件，问 TA 能不能接手。"],
    ["要少靠", "你说出要少靠的那一件，问 TA 能不能换个做法。"],
    ["日支相同", "这次你先改一点，下次 TA 先改一点。"],
    ["你会想把节奏放慢", "你对 TA 说“我想慢一点”。TA 听到就停。"],
    ["TA 会想把节奏放慢", "TA 说想慢，你就停。"],
    ["TA 照顾得多", "你这周先问一句 TA 最近怎么样。"],
    ["你照顾得多", "你事情多了要说。也问 TA 要不要你继续。"],
    ["停在同一个地方", "可以换个地方再谈，你约，或者让 TA 约。"],
    ["一起这样", "你说出“我们都这样了”，再听 TA 认不认。"],
    ["不习惯说开", "你先说不同意见，留时间让 TA 回。"],
    ["", "你先说卡在哪，再问 TA 卡在哪。"],
  ],
  family: [
    [["你要少靠", "TA 要少靠"], "你说出你要少靠的那一件，也问 TA 的那一件。"],
    ["TA 这边会先想一想", "你问 TA 在想的是哪一件，这周少提一次。"],
    ["TA 常先动手", "你问 TA 想做哪一件，定了就按这个来。"],
    ["先落到 TA 这里", "你问 TA 是哪一件先落到这边，这周你来做。"],
    ["TA 要少靠", "你问 TA 要少靠的是哪一件，这周少让 TA 做一次。"],
    ["日支相冲", "你定你那一块，TA 定 TA 那一块。"],
    ["你这边会先想一想", "你说出在想的那一件，这周少做一次。"],
    ["你常先动手", "你问 TA 谁来做，定了就按这个来。"],
    ["先落到你这里", "你说出先落到你这里的那一件，这周换 TA 来。"],
    ["要少靠", "你说出要少靠的那一件，这周少做一次。"],
    ["日支相同", "这回你先让，下回 TA 先让。"],
    ["你会想把节奏放慢", "你想慢，当时就对 TA 说。"],
    ["TA 会想把节奏放慢", "TA 想慢时，你先问 TA 的想法。"],
    ["TA 照顾得多", "TA 事情多了要说。你这周做一件 TA 在做的事。"],
    ["你照顾得多", "你事情多了要说。让 TA 这周做一件你在做的事。"],
    ["停在同一个地方", "你说给一个人听，TA 说给另一个人听。"],
    ["一起这样", "你先说出自己用过头了，也让 TA 可以说。"],
    ["不习惯说开", "你说一句，再听 TA 一句。别猜。"],
    ["", "你说你的感受，再问 TA 的感受。"],
  ],
  work: [
    [["你要少靠", "TA 要少靠"], "你写下耗你的那一件，也问 TA 耗在哪一件。"],
    ["TA 这边会先想一想", "你问 TA 在想的是哪一件，一起看要不要改分工。"],
    ["TA 常先动手", "你和 TA 定好谁负责，写下来再做。"],
    ["先落到 TA 这里", "你问 TA 耗在哪一件，看能不能换分工。"],
    ["TA 要少靠", "你问 TA 耗在哪一件，看能不能换分工。"],
    ["日支相冲", "你写你的做法，TA 写 TA 的。会后再定用哪一版。"],
    ["你这边会先想一想", "你写下在想的那一件，问 TA 要不要改分工。"],
    ["你常先动手", "你问 TA 谁负责，写下来再做。"],
    ["先落到你这里", "你说出耗你的那一件，问 TA 能不能换分工。"],
    ["要少靠", "你说出耗你的那一件，问 TA 能不能换分工。"],
    ["日支相同", "这一版你先调，下一版 TA 先调。"],
    ["你会想把节奏放慢", "你对 TA 说“这次先到这里”。"],
    ["TA 会想把节奏放慢", "让 TA 说“这次先到这里”。你把下一步改到明天。"],
    ["TA 照顾得多", "让 TA 放手一件事，你自己定。"],
    ["你照顾得多", "你放手一件事，让 TA 自己定。"],
    ["停在同一个地方", "你问一个别人，也让 TA 问另一个人。"],
    ["一起这样", "你标出你看到的风险，再让 TA 标 TA 的。"],
    ["不习惯说开", "你写一条不同意见，TA 也写一条。"],
    ["", "你说你的难处，再问 TA 的难处。"],
  ],
};
const TIP_MORE = {
  he: {
    lover: "你当天说出不同的那句，也听 TA 的。",
    friend: "你约一件具体的事，问 TA 去不去。",
    family: "你直接说不同的那句，再问 TA。",
    work: "你写下各自负责的，问 TA 要不要改。",
  },
  spark: {
    lover: "你先说好这次不翻旧账，再问 TA 认不认。",
    friend: "你说你的看法，TA 说 TA 的。",
    family: "你划出你说了算的那一块，留一块给 TA。",
    work: "你只谈这一件事，谈完问 TA 用哪一版。",
  },
  mutual: {
    lover: "你把谢谢说出来，再问 TA 需要你补哪一件。",
    friend: "你先问 TA 会怎么做。TA 也可以问你。",
    family: "你做你擅长的，TA 做 TA 擅长的。",
    work: "你做不好的交给 TA，TA 做不好的你接。",
  },
  // 这两种分方向：iCare、iPush 是你这一边在照顾、在推，tCare、tPush 是 TA 那一边
  iCare: {
    lover: "你事情多了就说，也留一件事让 TA 来做。",
    friend: "你事情多了就对 TA 说，也说说你自己的事。",
    family: "你事情多了就说，也问 TA 事情多不多。",
    work: "你放手一件事，让 TA 自己定。",
  },
  tCare: {
    lover: "你这周反过来做一件，做了告诉 TA。",
    friend: "你先问一句 TA 最近怎么样。",
    family: "你这周接过一件 TA 常做的事。",
    work: "你试着自己定一件事，定完告诉 TA。",
  },
  iPush: {
    lover: "你先听完，再问 TA 想要什么。",
    friend: "你说方向之前，可以先问 TA 卡在哪。",
    family: "你问完 TA 的想法，再说你自己的那一句。",
    work: "你定方向时，留一步让 TA 改。",
  },
  tPush: {
    lover: "你想要什么，直接对 TA 说。",
    friend: "你想慢，就直接对 TA 说。",
    family: "你想慢，当时就对 TA 说。",
    work: "你落实时有不同想法，当时就对 TA 说。",
  },
  same: {
    lover: "你去问一个人，也让 TA 去问另一个人。",
    friend: "你发现一起停在一件事上，可以和 TA 换个地方再谈。",
    family: "你去说给一个人听，也让 TA 去说。",
    work: "你问一个别人，也让 TA 问一个别人。",
  },
};
function withMore(line, relation, book) {
  const rows = book[relation] || book.friend;
  // 关键词写成数组时，这几个词都要出现
  const hit = rows.find(([k]) => !k || [].concat(k).every((x) => line.includes(x)));
  return line + (hit ? hit[1] : "");
}
function tipMore(type, relation, rel) {
  const row = TIP_MORE[type === "care" || type === "push" ? rel : type] || TIP_MORE.same;
  return row[relation] || row.friend;
}


// ---------------------------------------------------------------------------
// 神煞里的缘分：你的记号落在 TA 身上，TA 的记号也要落回来看你。两边各留几条，不整份列出
// ---------------------------------------------------------------------------
// 先说相处里的情形，再说记号落在谁身上。on 是记号落上去的人，owner 是记号的主人。
// 相邻两条交替：一条先写情形，下一条先写落点，避免每条都是同一个句式。
// 两边都有同一个记号时用 BOTH，只说一次，两处落点写在同一句里。
const MARK_ONE = {
  天乙贵人: (owner, on) => `${on}在${owner}遇到难处时帮忙`,
  太极贵人: (owner, on) => `聊到比较深的话题，${on}听得进去`,
  文昌贵人: (owner, on) => `一起学东西、写东西，${on}适合坐在旁边`,
  禄神: (owner, on) => `日子的安排，${on}这边比较稳当`,
  金舆: (owner, on) => `和${on}在一起，起居比较安稳`,
  国印: (owner, on) => `要办的事，${owner}可以交给${on}`,
  福星贵人: (owner, on) => `和${on}一起吃饭、一起出门，都合适`,
  红艳: (owner, on) => `${on}对${owner}有亲近的吸引`,
  桃花: (owner, on) => `${on}和${owner}来往比较自然`,
  驿马: (owner, on) => `出门、换地方，${on}会先提起`,
  华盖: (owner, on) => `想安静的时候，${on}陪着，也不用说话`,
  将星: (owner, on) => `要定一件事，${on}可以先说`,
  红鸾: () => "你们之间有婚恋的记号",
  天喜: (owner, on) => `高兴的事，适合和${on}一起说`,
  学堂: (owner, on) => `学一件东西，可以和${on}一起`,
  流霞: (owner, on) => `${owner}和${on}相处，有小的来回，可以当天说开`,
  劫煞: (owner, on) => `事情赶在一起，可以先说好谁做哪一件`,
  亡神: (owner, on) => `安排有变动，${owner}和${on}可以当天对一下`,
  灾煞: (owner, on) => `出门、赶时间，${owner}和${on}可以先提一句`,
};
const MARK_BOTH = {
  天乙贵人: "难处来的时候，彼此帮忙",
  太极贵人: "聊到比较深的话题，你们都听得进去",
  文昌贵人: "一起学东西、写东西，你们适合坐在一处",
  禄神: "日子的安排，你们都比较稳当",
  金舆: "起居上，你们在一起比较安稳",
  国印: "要办的事，你们可以交给对方",
  福星贵人: "一起吃饭、一起出门，是你们轻松的时候",
  红艳: "你们之间有亲近的吸引",
  桃花: "你们来往比较自然",
  驿马: "出门、换地方，你们会互相约",
  华盖: "想安静的时候，可以一起待着，也不用说话",
  将星: "要定一件事，可以轮流先说",
  红鸾: "你们之间有婚恋的记号",
  天喜: "高兴的事，你们适合一起说",
  学堂: "学一件东西，你们可以一起",
  流霞: "相处里有小的来回，可以当天说开",
  劫煞: "事情赶在一起，可以先说好谁做哪一件",
  亡神: "安排有变动，可以当天对一下",
  灾煞: "出门、赶时间，可以先互相提一句",
};
const BAD_MARK = new Set(["劫煞", "亡神", "灾煞", "流霞"]);
function markLine(say, where, placeFirst) {
  return gap(placeFirst ? `${where}。${say}。` : `${say}。${where}。`);
}
const POSN = { day: "日柱", month: "月柱", year: "年柱", hour: "时柱" };
const gap = (s) => s.replace(/([A-Za-z])(?=[\u4e00-\u9fff])/g, "$1 ").replace(/(?<=[\u4e00-\u9fff])(?=[A-Za-z])/g, " ");
const pillarsOf = (rep) => Object.fromEntries(rep.table.map((t) => [t.key, t.unknown ? null : { gan: t.gan, zhi: t.zhi }]));
function crossShensha(me, ta, sexMe, sexTa) {
  const hits = (from, to, sex, owner, on) => {
    const pa = pillarsOf(from), out = [], seen = new Set();
    for (const k of ["day", "month", "year", "hour"]) {
      const t = to.table.find((x) => x.key === k);
      if (!t || t.unknown) continue;
      const names = shenshaAll({ ...pa, hour: { gan: "甲", zhi: t.zhi } }, sex).hour.filter((n) => MARK_ONE[n]);
      for (const n of names) {
        if (seen.has(n)) continue;
        seen.add(n);
        out.push({ name: n, pos: POSN[k], owner, on });
      }
    }
    return out;
  };
  // 两边分开留，不把 TA 看你的那几条切掉。同一个记号只留最先对上的那一柱。
  const take = (list) => [...list.filter((x) => !BAD_MARK.has(x.name)).slice(0, 3), ...list.filter((x) => BAD_MARK.has(x.name)).slice(0, 1)];
  const mine = take(hits(me, ta, sexMe, "你", "TA"));
  const theirs = take(hits(ta, me, sexTa, "TA", "你"));
  const otherPos = new Map(theirs.map((x) => [x.name, x.pos]));
  const used = new Set();
  const lines = [];
  let placeFirst = false;
  const push = (h, posOnMe) => {
    if (used.has(h.name)) return;
    used.add(h.name);
    // 同一个记号两边都有：情形只说一次，两处落点写在一起，不再换主语说两遍。
    const say = posOnMe ? MARK_BOTH[h.name] : MARK_ONE[h.name](h.owner, h.on);
    const where = posOnMe
      ? `你的${h.name}落在TA的${h.pos}，TA的${h.name}落在你的${posOnMe}`
      : `${h.owner}的${h.name}落在${h.on}的${h.pos}`;
    lines.push(markLine(say, where, placeFirst));
    placeFirst = !placeFirst;
  };
  for (const h of mine) push(h, otherPos.get(h.name));
  for (const h of theirs) push(h, null);
  if (!mine.length) lines.unshift(gap("你的常见记号没有正好落在TA身上。"));
  if (!theirs.length) lines.push(gap("TA的常见记号没有正好落在你身上。"));
  return lines;
}

// ---------------------------------------------------------------------------
// 近期关系（上周、本周、下周）：每天的流日干支，和两个人的日柱合、冲、刑、害、破。
// 会变，所以归会员；合盘长文是写定的，页面上不再把这一段放进去。
// ---------------------------------------------------------------------------
const gzOfDay = (dn) => { const i = (((dn + 17) % 60) + 60) % 60; return GAN[i % 10] + ZHI[i % 12]; };
const WEEKDAY = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const GOOD_K = ["合", "半合"], ROUGH_K = ["冲", "刑", "害", "破"];
const KIND_WORD = { 合: "相合", 半合: "同属一个三合局", 冲: "相冲", 刑: "相刑", 害: "相害", 破: "相破" };
const DAY_MEAN = { 冲: "小事上的节奏不一样", 刑: "话说重了要多停一下", 害: "容易把小地方放在心上", 破: "安排容易被打乱" };
const WEEK_ACT = {
  lover: {
    good: { do: ["把见面放在相合的那几天", "心里的话挑一天说开"], skip: ["相冲的日子谈必须马上定的事", "因为一两句不同就翻以前的事"] },
    rough: { do: ["先说好只谈眼前这一件事", "想说开的话放到相合的那天"], skip: ["相冲的日子安排重要谈话", "用沉默等对方先开口"] },
    calm: { do: ["按平常的节奏见面、发消息", "有一件想一起做的小事，就这周做"], skip: ["因为没什么起伏就不联系", "把小事攒着不说"] },
  },
  friend: {
    good: { do: ["约出来见一面，或互相帮一个小忙", "有误会就这周说开"], skip: ["因为关系好就省掉把话说清楚", "相冲的日子为小事分输赢"] },
    rough: { do: ["把事情和情绪分开说", "相合的那天再约"], skip: ["相冲的日子分对错", "因为一次没回消息就不再联系"] },
    calm: { do: ["平常怎么联系还怎么联系", "有一件想一起做的事，直接约"], skip: ["因为没什么事就不说话", "把对方的忙当成自己的事"] },
  },
  family: {
    good: { do: ["一起吃一顿饭，或打一个电话", "家里的事挑相合的那天商量"], skip: ["相冲的日子当众指出对方", "把旧事在饭桌上重新说一遍"] },
    rough: { do: ["先听完再回", "重要的话换到旁边的日子"], skip: ["相冲的日子分谁对", "用不管来表示不满"] },
    calm: { do: ["按平常的节奏见面、打电话", "有一件家里的小事，这周说定"], skip: ["因为平常就不再问一句", "把没说出口的在意攒着"] },
  },
  work: {
    good: { do: ["把要一起做的事放在相合的那几天", "分工写清楚再开始"], skip: ["因为合作顺就省掉确认", "相冲的日子当场改方案"] },
    rough: { do: ["只谈这一件事，不谈人", "重要的决定换一天再定"], skip: ["相冲的日子开必须当场定的会", "把私人情绪带进这件事"] },
    calm: { do: ["按原来的节奏推进", "有一件没对齐的事，这周写下来"], skip: ["因为没什么摩擦就不再确认", "把没说清的分工拖着"] },
  },
};
function daySide(gz, who, pillar) {
  const r = zhiRel(gz[1], pillar.zhi), kinds = r.kinds.map((k) => k.kind);
  const g = GOOD_K.find((k) => kinds.includes(k)), b = ROUGH_K.find((k) => kinds.includes(k));
  const gh = ganRel(gz[0], pillar.gan).kind === "合";
  const bits = [];
  if (gh) bits.push(`天干${gz[0]}和${who}的${pillar.gan}相合，话容易说开`);
  if (g) bits.push(`地支${gz[1]}和${who}的${pillar.zhi}${KIND_WORD[g]}，相处容易靠近`);
  if (b) bits.push(`地支${gz[1]}和${who}的${pillar.zhi}${KIND_WORD[b]}，${DAY_MEAN[b]}`);
  return { tone: b ? "rough" : g || gh ? "good" : "calm", s: bits.length ? bits.join("，") : `和${who}的日柱没有明显的合与冲` };
}
// 一周的总结按身份写。both、good、rough、none 是这一周的大致情况，后面几项接具体的日子。
const WEEK_READ = {
  lover: {
    head: { good: "容易亲近的一周", rough: "需要多体谅的一周", calm: "平稳的一周" },
    both: "这周有亲近的时候，也有需要多体谅的时候。", good: "这周两个人比较亲近。", rough: "这周有几处需要多体谅，其余时候和平常一样。", none: "这周两个人的相处和平常一样。",
    near: "更容易亲近，想见面、想说的话可以放在这几天。", moreNear: "亲近的时候多，想见面、想说的话可以放在这一周。", rub: "容易各说各的，重要的话换到旁边的日子。", moreRub: "各说各的时候多，重要的话先缓一缓。",
    nearSoft: "相对好说话，想说开可以放在这几天。", rubSoft: "容易各说各的，这些时候先把眼前的事说完。", calm: "没有哪一天特别突出，按平常的节奏相处就好。",
  },
  friend: {
    head: { good: "聊得来的一周", rough: "需要互相担待的一周", calm: "平稳的一周" },
    both: "这周有聊得来的时候，也有需要互相担待的时候。", good: "这周和这位朋友比较聊得来。", rough: "这周有几处需要互相担待，其余时候和平常一样。", none: "这周和这位朋友的来往和平常一样。",
    near: "更聊得来，想约见面或者谈点心里话，可以放在这几天。", moreNear: "聊得来的时候多，想约见面可以放在这一周。", rub: "容易话不投机，要紧的事换到旁边的日子。", moreRub: "话不投机的时候多，要紧的事先缓一缓。",
    nearSoft: "相对聊得来，想说开可以放在这几天。", rubSoft: "可能话不投机，这些时候先聊点轻松的。", calm: "没有哪一天特别突出，想联系就联系。",
  },
  family: {
    head: { good: "家里融洽的一周", rough: "需要多让一步的一周", calm: "平稳的一周" },
    both: "这周有融洽的时候，也有需要多让一步的时候。", good: "这周家里的气氛比较融洽。", rough: "这周有几处需要多让一步，其余时候和平常一样。", none: "这周家里的相处和平常一样。",
    near: "家里比较好说话，要商量的事可以放在这几天。", moreNear: "好说话的时候多，要商量的事可以放在这一周。", rub: "容易为小事多说几句，要紧的事换到旁边的日子。", moreRub: "多说几句的时候多，要紧的事先缓一缓。",
    nearSoft: "相对好说话，要商量的事可以放在这几天。", rubSoft: "容易为家务小事多说几句，这些时候先把眼前的事做完。", calm: "没有哪一天特别突出，照常过日子就好。",
  },
  work: {
    head: { good: "配合顺的一周", rough: "需要多沟通的一周", calm: "平稳的一周" },
    both: "这周有配合顺畅的时候，也有需要多沟通的时候。", good: "这周和这位同事配合比较顺。", rough: "这周有几处需要多沟通，其余时候和平常一样。", none: "这周和这位同事的配合和平常一样。",
    near: "配合更顺，要对齐的事可以放在这几天。", moreNear: "配合顺的时候多，要对齐的事可以放在这一周。", rub: "容易在做法上有分歧，要紧的决定换到旁边的日子。", moreRub: "有分歧的时候多，要紧的决定先缓一缓。",
    nearSoft: "沟通比较顺，要对齐的事可以放在这几天。", rubSoft: "做法上可能有分歧，这些时候先把各自的部分做完。", calm: "没有哪一天特别突出，按原来的安排推进就好。",
  },
};
function weekRead(mood, good, rough, days, relation) {
  const r = WEEK_READ[relation] || WEEK_READ.friend;
  const names = (tone) => days.filter((d) => d.tone === tone).map((d) => d.w);
  const near = names("good"), rub = names("rough");
  const count = good && rough ? r.both : good ? r.good : rough ? r.rough : r.none;
  if (mood === "good") return count + (near.length ? `${near.join("、")}${r.near}` : r.moreNear) + (rub.length ? `${rub.join("、")}${r.rubSoft}` : "");
  if (mood === "rough") return count + (rub.length ? `${rub.join("、")}${r.rub}` : r.moreRub) + (near.length ? `${near.join("、")}${r.nearSoft}` : "");
  return count + r.calm;
}
function weekCard(me, ta, startDn, label, relation = "friend") {
  const dm = me.table.find((t) => t.key === "day"), dt = ta.table.find((t) => t.key === "day");
  let good = 0, rough = 0;
  const notes = [], days = [];
  for (let i = 0; i < 7; i++) {
    const dn = startDn + i, gz = gzOfDay(dn), w = WEEKDAY[(dn + 4) % 7];
    const t = new Date(dn * 86400000);
    const hits = [];
    for (const [who, d] of [["你", dm], ["TA ", dt]]) {
      const r = zhiRel(gz[1], d.zhi), kinds = r.kinds.map((k) => k.kind);
      const g = GOOD_K.find((k) => kinds.includes(k)), b = ROUGH_K.find((k) => kinds.includes(k)), gh = ganRel(gz[0], d.gan).kind === "合";
      if (g || gh) { good++; notes.push({ ok: true, s: `${w}（${gz}日）：流日和${who}的日柱${gh ? `天干${gz[0]}${d.gan}相合` : `地支${gz[1]}${d.zhi}${KIND_WORD[g]}`}。` }); }
      if (b) { rough++; notes.push({ ok: false, s: `${w}（${gz}日）：流日地支${gz[1]}和${who}的日支${d.zhi}${KIND_WORD[b]}。` }); }
      hits.push(daySide(gz, who, d));
    }
    const tone = hits.some((h) => h.tone === "rough") ? "rough" : hits.some((h) => h.tone === "good") ? "good" : "calm";
    days.push({ w, date: `${t.getUTCMonth() + 1} 月 ${t.getUTCDate()} 日`, gz, tone, line: `${hits.map((h) => h.s).join("。")}。` });
  }
  const t0 = new Date(startDn * 86400000), t6 = new Date((startDn + 6) * 86400000);
  const range = `${t0.getUTCMonth() + 1} 月 ${t0.getUTCDate()} 日 – ${t6.getUTCMonth() + 1} 月 ${t6.getUTCDate()} 日`;
  const mood = good >= 2 && good > rough ? "good" : rough >= 2 && rough > good ? "rough" : "calm";
  const head = (WEEK_READ[relation] || WEEK_READ.friend).head[mood];
  const tip = {
    good: "想谈事情、约见面、说开心里话，可以放在这一周的相合日里。",
    rough: "小事上的节奏不一样。可以先说好这次只谈眼前这一件，相冲的日子少安排重要的谈话。",
    calm: "没有特别的起伏，按平常的节奏相处就好。",
  }[mood];
  const act = (WEEK_ACT[relation] || WEEK_ACT.friend)[mood];
  const pick = [...notes.filter((n) => n.ok === (mood !== "rough")), ...notes.filter((n) => n.ok === (mood === "rough"))].slice(0, 3).map((n) => n.s);
  return { label, range, head, mood, tip, notes: pick, good, rough, read: weekRead(mood, good, rough, days, relation), days, do: act.do, skip: act.skip };
}
function recentWeeks(me, ta, now, relation) {
  const dn = dayNumber(now.year, now.month, now.day), monday = dn - ((((dn + 4) % 7) + 6) % 7);
  return [weekCard(me, ta, monday - 7, "上周", relation), weekCard(me, ta, monday, "本周", relation), weekCard(me, ta, monday + 7, "下周", relation)];
}
export function pairWeeks(me, ta, relation = "friend", now) {
  const n = now || (() => { const t = new Date(Date.now() + 8 * 3600e3); return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }; })();
  return recentWeeks(me, ta, n, relation);
}

// 没开通时只留每周一句，不带每一天、可以做、先别做。
export function weeksPeek(weeks) {
  return (weeks || []).slice(0, 3).map((w) => ({ label: w.label, read: firstSay(w.read) }));
}

/**
 * 详细合盘。me、ta 是 buildReport 的结果；meta：{ a: { sex, birthYear }, b: { sex, birthYear } }（a 是你，b 是 TA）。
 * 返回页面要的全部内容，页面不用再算。
 */
export function pairDetail(me, ta, relation = "friend", meta = { a: {}, b: {} }) {
  const base = pairMatch(me, ta, relation);
  const rk = SCENE_TITLE[relation] ? relation : "friend"; // 素材按这四种关系取
  const dm = me.table.find((t) => t.key === "day"), dt = ta.table.find((t) => t.key === "day");
  const elMe = me.me, elTa = ta.me;
  const rel = dayRelation(elMe, elTa);
  const tGod = showShishen(shishenOf(GAN.indexOf(dm.gan), GAN.indexOf(dt.gan))); // TA 是你的
  const iGod = showShishen(shishenOf(GAN.indexOf(dt.gan), GAN.indexOf(dm.gan))); // 你是 TA 的
  const dayGanRel = ganRel(dm.gan, dt.gan), dayZhiRel = zhiRel(dm.zhi, dt.zhi);
  // 日支（配偶宫）里 TA 对你是哪种十神，反过来也看：日常里被对方哪一面触动
  const zhiGodOf = (rep, zhi) => showShishen(shishenOf(GAN.indexOf(rep.table.find((t) => t.key === "day").gan), GAN.indexOf(CANGGAN[zhi][0])));
  const tZhiGod = zhiGodOf(me, dt.zhi), iZhiGod = zhiGodOf(ta, dm.zhi);

  // ---------- 谁照顾谁、谁拿主意 ----------
  let careA = 0, careB = 0; // careA：你照顾 TA 的依据多少
  const careWhy = [];
  // 日主之间的生养最直接，分量最重：别的依据持平时，也跟着它走
  if (rel === "iCare") { careA += 2.5; careWhy.push(`你的日主${elMe}生 TA 的日主${elTa}（${elMe}养着${elTa}）。`); }
  if (rel === "tCare") { careB += 2.5; careWhy.push(`TA 的日主${elTa}生你的日主${elMe}（${elTa}养着${elMe}）。`); }
  if (["正印", "偏印"].includes(tZhiGod)) { careB += 1; careWhy.push(`TA 的日支对你来说是${tZhiGod}，日常里 TA 更像照顾你的那一边。`); }
  if (["正印", "偏印"].includes(iZhiGod)) { careA += 1; careWhy.push(`你的日支对 TA 来说是${iZhiGod}，日常里你更像照顾 TA 的那一边。`); }
  const comp = yongshenComplement(me, ta);
  if (comp.helpA) { careB += comp.helpA.weight; careWhy.push(`TA 命盘里，你需要的${comp.helpA.phrase}，TA 在补你。`); }
  if (comp.helpB) { careA += comp.helpB.weight; careWhy.push(`你的命盘里，TA 需要的${comp.helpB.phrase}，你在补 TA。`); }
  if (isStrong(me) && isWeak(ta)) { careA += 1; careWhy.push("你的命盘力量足，TA 的力量偏弱，你有余力多照顾一点。"); }
  if (isStrong(ta) && isWeak(me)) { careB += 1; careWhy.push("TA 的命盘力量足，你的力量偏弱，TA 有余力多照顾一点。"); }
  const careWho = careA - careB >= 2 ? "a" : careB - careA >= 2 ? "b" : careA > careB ? "a?" : careB > careA ? "b?" : "both";
  const careText = {
    a: "更多是你在照顾 TA。你在这段关系里是托底的一方，别忘了也让 TA 照顾你一次。",
    "a?": "稍微多一点是你在照顾 TA，但差别不大，两个人都在付出。",
    b: "更多是 TA 在照顾你。TA 在这段关系里是托底的一方，你也可以多主动照顾 TA。",
    "b?": "稍微多一点是 TA 在照顾你，但差别不大，两个人都在付出。",
    both: "你们谁也不是固定的照顾者，谁事情多，谁先歇一下，轮流来。",
  }[careWho];

  let leadA = 0, leadB = 0;
  const leadWhy = [];
  if (rel === "iPush") { leadA += 2; leadWhy.push(`你的日主${elMe}管着 TA 的日主${elTa}。`); }
  if (rel === "tPush") { leadB += 2; leadWhy.push(`TA 的日主${elTa}管着你的日主${elMe}。`); }
  if (isStrong(me) && !isStrong(ta)) { leadA += 1; leadWhy.push("你的命盘力量比 TA 足，遇事更有主见。"); }
  if (isStrong(ta) && !isStrong(me)) { leadB += 1; leadWhy.push("TA 的命盘力量比你足，遇事更有主见。"); }
  const leadWho = leadA > leadB ? "a" : leadB > leadA ? "b" : "both";
  const leadText = {
    a: leadA - leadB >= 2 ? "更常拿主意的是你。TA 习惯跟着你的节奏，你定方向前先问问 TA 的想法。" : "稍微多一点是你拿主意，TA 也有自己的看法，别忘了问。",
    b: leadB - leadA >= 2 ? "更常拿主意的是 TA。你习惯跟着 TA 的节奏，想要什么就直接说出来。" : "稍微多一点是 TA 拿主意，你也有自己的看法，别忘了说。",
    both: "谁都能拿主意，没有固定的带头人。凡事商量着来，会比一个人说了算更顺。",
  }[leadWho];

  // 第二期：谁照顾谁、谁拿主意按“关系 × 强弱”各写一段，{X} 是做得更多的那一方；没审定就用上面原来的话
  const who2 = (w) => (w.startsWith("a") ? ["你", "TA"] : ["TA", "你"]);
  const careE = pairEntry(`pair.care.${rk}.${careWho === "both" ? "both" : careWho.endsWith("?") ? "light" : "strong"}`, meta);
  const leadE = pairEntry(`pair.lead.${rk}.${leadWho === "both" ? "both" : Math.abs(leadA - leadB) >= 2 ? "strong" : "light"}`, meta);
  const roles = {
    care: { who: careWho, text: careE ? pairWords(careE.body, ...who2(careWho)) : careText, why: careWhy },
    lead: { who: leadWho, text: leadE ? pairWords(leadE.body, ...who2(leadWho)) : leadText, why: leadWhy },
    feel: [`TA 是你的${tGod}：在 TA 身边，你容易${GOD_FEEL[tGod]}。`, `你是 TA 的${iGod}：在你身边，TA 容易${GOD_FEEL[iGod]}。`],
    daily: [`日常里，TA 的日支对你来说是${tZhiGod}：和 TA 过日子，你容易${GOD_FEEL[tZhiGod]}。`, `日常里，你的日支对 TA 来说是${iZhiGod}：和你过日子，TA 容易${GOD_FEEL[iZhiGod]}。`],
    tGod, iGod, tZhiGod, iZhiGod,
  };

  // ---------- 综合对比 ----------
  const yang = (rep) => {
    let y = 0, n = 0;
    for (const t of rep.table) if (!t.unknown) { n += 2; y += GAN.indexOf(t.gan) % 2 === 0 ? 1 : 0; y += ZHI.indexOf(t.zhi) % 2 === 0 ? 1 : 0; }
    const r = y / n;
    return r >= 0.62 ? "偏阳" : r <= 0.38 ? "偏阴" : "均衡";
  };
  const yMe = yang(me), yTa = yang(ta);
  const yearMe = me.table.find((t) => t.key === "year"), yearTa = ta.table.find((t) => t.key === "year");
  const nyMe = nayinOf(yearMe.gan, yearMe.zhi), nyTa = nayinOf(yearTa.gan, yearTa.zhi);
  const nyRel = (() => {
    const a = nyMe.slice(-1), b = nyTa.slice(-1);
    if (a === b) return { kind: "同", name: `都是${a}`, dir: null };
    if (SHENG[a] === b) return { kind: "生", name: `${nyMe}生${nyTa}`, dir: "ab" };
    if (SHENG[b] === a) return { kind: "生", name: `${nyTa}生${nyMe}`, dir: "ba" };
    if (KE[a] === b) return { kind: "管", name: `${nyMe}管着${nyTa}`, dir: "ab" };
    return { kind: "管", name: `${nyTa}管着${nyMe}`, dir: "ba" };
  })();
  const zodiacRel = zhiRel(yearMe.zhi, yearTa.zhi);
  const overview = [
    { key: "日主", a: `${dm.gan}${elMe}`, b: `${dt.gan}${elTa}`, rel: dayGanRel },
    { key: "日支", a: dm.zhi, b: dt.zhi, rel: dayZhiRel },
    { key: "格局", a: me.geju.name, b: ta.geju.name, rel: me.geju.name === ta.geju.name ? { kind: "同", name: "格局相同" } : null },
    { key: "阴阳", a: yMe, b: yTa, rel: yMe === yTa ? { kind: "同", name: "阴阳偏向一样" } : null },
    { key: "纳音", a: nyMe, b: nyTa, rel: nyRel },
    { key: "生肖", a: `${yearMe.zhi}（${ZODIAC[ZHI.indexOf(yearMe.zhi)]}）`, b: `${yearTa.zhi}（${ZODIAC[ZHI.indexOf(yearTa.zhi)]}）`, rel: zodiacRel },
  ];

  // ---------- 四柱对比 ----------
  const LABEL = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
  const hourOk = !me.table[3].unknown && !ta.table[3].unknown;
  const pillars = ["year", "month", "day", "hour"].map((k, i) => {
    const a = me.table[i], b = ta.table[i];
    if (a.unknown || b.unknown) return { key: k, label: LABEL[k], skipped: true, a: a.unknown ? null : a, b: b.unknown ? null : b };
    return { key: k, label: LABEL[k], a, b, ganRel: ganRel(a.gan, b.gan), zhiRel: zhiRel(a.zhi, b.zhi) };
  });

  // ---------- 五行对比、十神对比 ----------
  const wuA = Object.fromEntries(me.wuxing.map((w) => [w.element, w.score])), wuB = Object.fromEntries(ta.wuxing.map((w) => [w.element, w.score]));
  const wuP = [percents(wuA), percents(wuB)], wuT = [tagsOf(wuP[0]), tagsOf(wuP[1])];
  const wuxing = ["木", "火", "土", "金", "水"].map((e) => ({ element: e, a: wuP[0][e], b: wuP[1][e], aTag: wuT[0][e], bTag: wuT[1][e] }));
  const wuxingNotes = [];
  for (const w of me.wuxing) {
    const o = ta.wuxing.find((x) => x.element === w.element);
    // 第二期：每种五行一段，{A} 是少的一方，{B} 是多的一方；没审定就用原来的一句
    const wxE = pairEntry(`pair.wx.${w.element}`, meta);
    if (w.share < 0.14 && o.share >= 0.21) wuxingNotes.push(wxE ? pairWords(wxE.body, "你", "TA") : `你的${w.element}少，TA 的${w.element}多：TA 在这一块能补上你。`);
    if (o.share < 0.14 && w.share >= 0.21) wuxingNotes.push(wxE ? pairWords(wxE.body, "TA", "你") : `TA 的${w.element}少，你的${w.element}多：你在这一块能补上 TA。`);
  }
  const vA = godVoices(me), vB = godVoices(ta);
  const gA = Object.fromEntries(vA.map((v) => [v.god, v.score])), gB = Object.fromEntries(vB.map((v) => [v.god, v.score]));
  const gP = [percents(gA), percents(gB)], gT = [tagsOf(gP[0]), tagsOf(gP[1])];
  const gods = GOD_ORDER.map((g) => ({ god: g, a: gP[0][g], b: gP[1][g], aTag: gT[0][g], bTag: gT[1][g] }));

  // ---------- 相处解读 ----------
  const sections = [];
  // 第一章：两个日主放在一起写一段。天干按甲到癸排，排前面的是 {X}；同一个天干时 {X} 是你。
  const meFirst = GAN.indexOf(dm.gan) <= GAN.indexOf(dt.gan);
  const rizhuE = pairEntry(`pair.rizhu.${meFirst ? dm.gan + dt.gan : dt.gan + dm.gan}`, meta);
  sections.push({
    key: "look", title: rizhuE ? "你们各是什么样" : "你们怎么看对方",
    paras: rizhuE ? [pairWords(rizhuE.body, meFirst ? "你" : "TA", meFirst ? "TA" : "你")] : [
      `你的日主是${dm.gan}${elMe}，像${STEM_PICTURE[dm.gan]}；TA 的日主是${dt.gan}${elTa}，像${STEM_PICTURE[dt.gan]}。`,
      ...roles.feel,
    ],
    basis: [`日主：你${dm.gan}，TA ${dt.gan}。`, `两个日主的关系：${dayGanRel.name}。`],
  });

  // 第二章：日支不同，各写一段，再写碰在一起的一段。日支是同一个字时，两段只差名字，合成“你们的日支都是…”，不换名再说一遍。
  const zhiA = pairEntry(`pair.zhi.${dm.zhi}`, meta), zhiB = pairEntry(`pair.zhi.${dt.zhi}`, meta), zhiR = pairEntry(`pair.zhirel.${dayZhiRel.kind}.${rk}`, meta);
  const shareZhi = (body, zhi) => gap(body.replace(`{A}的日支是${zhi}`, `你们的日支都是${zhi}`).replaceAll("{A}", "你们"));
  const dayParas = zhiA && zhiB && zhiR
    ? dedupe(dm.zhi === dt.zhi
      ? [shareZhi(zhiA.body, dm.zhi), pairWords(zhiR.body, "你", "TA")]
      : [pairWords(zhiA.body, "你", "TA"), pairWords(zhiB.body, "TA", "你"), pairWords(zhiR.body, "你", "TA")])
    : [DAYZHI_TEXT[dayZhiRel.kind], ...roles.daily];
  const dayBasis = [`日支：你${dm.zhi}，TA ${dt.zhi}，${dayZhiRel.name}。`, "日支看的是日常相处。"];
  const sexMe = meta.a && meta.a.sex, sexTa = meta.b && meta.b.sex;
  // 伴侣星：正文只说落没落上。男命看财、女命看官，写在依据里。
  if (relation === "lover" && sexMe && sexTa && sexMe !== sexTa) {
    const star = (sex) => (sex === "男" ? ["正财", "偏财"] : ["正官", "七杀"]);
    const bits = [];
    if (star(sexMe).includes(tGod)) { dayParas.push("TA 落在你的伴侣星上。"); bits.push(`你的伴侣星是${tGod}`); }
    if (star(sexTa).includes(iGod)) { dayParas.push("你落在 TA 的伴侣星上。"); bits.push(`TA 的伴侣星是${iGod}`); }
    if (bits.length) dayBasis.push(`男命看财星、女命看官杀。${bits.join("，")}。`);
  }
  sections.push({ key: "day", title: "日常相处（日柱）", paras: dayParas, basis: dayBasis });

  const TITLE = { year: "早年的背景", month: "做事和想法", hour: "对未来的打算" };
  const HABIT = { year: "家里的习惯", month: "做事的习惯", hour: "以后的安排" };
  for (const p of pillars.filter((x) => x.key !== "day")) {
    const nm = PILLAR_NAME[p.key];
    if (p.skipped) {
      if (p.key === "hour") sections.push({ key: p.key, title: `${TITLE.hour}（${nm}）`, paras: ["有一方没填出生时间，对未来的打算先空着。填上时间，这里会补上你们各自的安排。"], basis: [] });
      continue;
    }
    const gYou = showShishen(shishenOf(GAN.indexOf(dm.gan), GAN.indexOf(p.b.gan)));
    const gTa = showShishen(shishenOf(GAN.indexOf(dt.gan), GAN.indexOf(p.a.gan)));
    const zYou = zhiGodOf(me, p.b.zhi);
    const zTa = zhiGodOf(ta, p.a.zhi);
    // 第三章：天干的十神按“哪一柱 × 哪个十神”各写一段，两个方向各取一段；地支的十神只留在依据里，
    // 不再拿同一组短语把四个位置都说一遍。两段都有才用新的，缺一段就整节用原来的。
    const zhuYou = pairEntry(`pair.zhu.${nm}.${gYou}`, meta), zhuTa = pairEntry(`pair.zhu.${nm}.${gTa}`, meta);
    sections.push({
      key: p.key, title: `${TITLE[p.key]}（${nm}）`,
      paras: zhuYou && zhuTa ? dedupe([
        openLine(p.key, p.ganRel),
        pairWords(zhuYou.body, "你", "TA"),
        // 两个人看对方的这一柱是同一个十神时，两段只差主语，只写一段，另一个方向用一句话带过
        gYou === gTa ? `反过来，TA 看你${{ year: "早年的背景和家里的做法", month: "做事和花费的习惯", hour: "对以后的打算" }[p.key]}，也是同样的感觉。` : pairWords(zhuTa.body, "TA", "你"),
        `${HABIT[p.key]}，${phrase(p.zhiRel)}。`,
      ]) : [
        openLine(p.key, p.ganRel),
        `TA 的${p.b.gan}对你是${gYou}：你容易${GOD_FEEL[gYou]}。`,
        `你的${p.a.gan}对 TA 是${gTa}：TA 容易${GOD_FEEL[gTa]}。`,
        `${HABIT[p.key]}，${phrase(p.zhiRel)}。TA 的${p.b.zhi}对你是${zYou}：你容易${GOD_FEEL[zYou]}。`,
        `你的${p.a.zhi}对 TA 是${zTa}：TA 容易${GOD_FEEL[zTa]}。`,
      ],
      basis: [`${nm}：你${p.a.gan}${p.a.zhi}，TA ${p.b.gan}${p.b.zhi}。`, `天干：${p.ganRel.name}；地支：${p.zhiRel.name}。`, `天干对你是${gYou}，对 TA 是${gTa}。地支对你是${zYou}，对 TA 是${zTa}。`],
    });
  }

  const shaLines = crossShensha(me, ta, meta.a && meta.a.sex, meta.b && meta.b.sex);
  sections.push({
    key: "sha", title: "命里的缘分记号（神煞）",
    paras: dedupe(shaLines), // 红鸾两边都有时，“你们之间有婚恋的记号”只说一遍
    basis: ["只取最常见的查法，当作提示。先看你的记号落在 TA 身上，再看 TA 的记号落在你身上。"],
  });
  const tMe = vA.slice(0, 2), tTa = vB.slice(0, 2);
  const asWho = (who, text) => gap(String(who).trim() === "TA" ? text.replaceAll("你", "TA") : text);
  const voice = (who, v, rank) => `${who}${rank}是${v.god}（${v.tag}）。用得好，${asWho(who, v.good)}。用过头，${asWho(who, v.over)}。`;
  const next = (who, v) => v && v.score > 0 ? voice(who, v, "其次") : null;
  // 两个人最重的是同一种倾向时，“用得好、用过头”的话一样，只写一遍（dedupe）
  sections.push({ key: "mind", title: "性格倾向放一起看", paras: dedupe([
    voice("你", tMe[0], "最重的"),
    next("你", tMe[1]),
    voice("TA ", tTa[0], "最重的"),
    next("TA ", tTa[1]),
    tMe[0].god === tTa[0].god
      ? `你们最重的都是${tMe[0].tag}。用过头时是同一件事。你先说出来，也可以等 TA 先说。`
      : `你习惯${tMe[0].tag}，TA 习惯${tTa[0].tag}。你看见自己用过头时说出来，再问 TA 是不是也过头了。`,
  ].filter(Boolean)), basis: ["你的两种和 TA 的两种分开看。"] });

  // ---------- 大运、流年 ----------
  const stepText = (rep, who) => {
    const s = rep.nowStep;
    if (!s) return `${who}还没起运。`;
    const [g, z] = s.shishen.split(" · ");
    return `${who}现在走的是${s.gz}运（${s.startAge}–${s.startAge + 9} 岁），天干是${g}，地支是${z}。`;
  };
  const yearCross = (rep, other, who, whose) => {
    const z = rep.year.gz[1], odz = other.table.find((t) => t.key === "day").zhi;
    const how = heWith(z, odz) ? "相合，这一年适合把见面和要紧的话放在一起" : chongWith(z, odz) ? "相冲，这一年的安排适合留松一点" : null;
    return how ? `${who}今年的流年地支${z}和${whose}日支${odz}${how}。` : null;
  };
  const oldNow = [stepText(me, "你"), stepText(ta, "TA "),
    `今年（${me.year.year} 年）是${me.year.gz}年：对你的天干是${me.year.shishen.split(" · ")[0]}，对 TA 的天干是${ta.year.shishen.split(" · ")[0]}。`,
    yearCross(me, ta, "你", "TA 的"), yearCross(ta, me, "TA ", "你的")].filter(Boolean);
  // 第五章：两个人现在各走哪一类运，再加今年起 5 年里最多 3 个值得提前说一声的年份。
  // 年份按流年地支和两个人的日支来分：都相合、都有变动、一合一变、只有一方相合、只有一方有变动。不预言事件，只说适合怎么安排。
  const stepNew = (rep, a, b) => {
    const s = rep.nowStep;
    const e = s && pairEntry(`pair.step.${s.shishen.split(" · ")[0]}.${rk}`, meta);
    return e ? pairWords(e.body, a, b) : null;
  };
  const stateOf = (z, d) => {
    const ks = zhiRel(z, d).kinds.map((k) => k.kind);
    const he = ks.includes("合") || ks.includes("半合"), dong = ["冲", "刑", "害", "破"].some((k) => ks.includes(k));
    return he && dong ? "mixed" : he ? "he" : dong ? "dong" : "none";
  };
  const YEAR_ORDER = ["he2", "dong2", "mix", "oneHe", "oneDong"];
  const yearNotes = (() => {
    const y0 = (meta.now && meta.now.year) || me.year.year, out = [];
    for (let y = y0; y < y0 + 5; y++) {
      const gz = liunianGz(y), sa = stateOf(gz[1], dm.zhi), sb = stateOf(gz[1], dt.zhi);
      let type = null, first = "你", second = "TA";
      if (sa === "he" && sb === "he") type = "he2";
      else if (sa === "dong" && sb === "dong") type = "dong2";
      else if (sa === "he" && sb === "dong") type = "mix";
      else if (sa === "dong" && sb === "he") { type = "mix"; first = "TA"; second = "你"; }
      else if (sa === "he" && sb === "none") type = "oneHe";
      else if (sa === "none" && sb === "he") { type = "oneHe"; first = "TA"; second = "你"; }
      else if (sa === "dong" && sb === "none") type = "oneDong";
      else if (sa === "none" && sb === "dong") { type = "oneDong"; first = "TA"; second = "你"; }
      const e = type && pairEntry(`pair.year.${type}.${rk}`, meta);
      if (e) out.push({ y, type, kind: type, text: `${y} 年（${gz}年）：${pairWords(e.body, first, second)}` });
    }
    // 同一类型的年份只留最早的一个，不然两个年份读到同一句话（有的句子里没有“你”“TA”，主语一换也一样）
    const seen = new Set();
    const uniq = out.filter((x) => (seen.has(x.kind) ? false : (seen.add(x.kind), true)));
    return uniq.sort((p, q) => YEAR_ORDER.indexOf(p.type) - YEAR_ORDER.indexOf(q.type) || p.y - q.y).slice(0, 3).sort((p, q) => p.y - q.y).map((x) => x.text);
  })();
  const stepA = stepNew(me, "你", "TA"), stepB = stepNew(ta, "TA", "你");
  const newNow = [stepA, stepB, ...yearNotes].filter(Boolean);
  const luck = {
    // 新文字有就用；原来那几句（走的哪步运、今年的天干地支）放进 facts，在对照表里看
    now: stepA && stepB ? newNow : oldNow,
    facts: stepA && stepB ? oldNow : [],
    a: me.dayun.map((d) => ({ startAge: d.startAge, gz: d.gz, year: d.startYear ?? (((meta.a && meta.a.birthYear) || 0) + d.startAge), isNow: d.isNow })),
    b: ta.dayun.map((d) => ({ startAge: d.startAge, gz: d.gz, year: d.startYear ?? (((meta.b && meta.b.birthYear) || 0) + d.startAge), isNow: d.isNow })),
  };

  const now = meta.now || (() => { const t = new Date(Date.now() + 8 * 3600e3); return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }; })();
  const weeks = recentWeeks(me, ta, now, relation);
  // 第六章：在一起会遇到的事。按关系取四个场景（后两个第二期才审定，没审定就只有前两个），文字由搭配类型选；多照顾、多拿主意的搭配里，{X} 是做得更多的那一方。
  const lead = base.type === "care" ? (rel === "iCare" ? ["你", "TA"] : ["TA", "你"])
    : base.type === "push" ? (rel === "iPush" ? ["你", "TA"] : ["TA", "你"]) : ["你", "TA"];
  const scenes = SCENE_TITLE[rk].map((title, i) => {
    const e = pairEntry(`pair.scene.${rk}.${base.type}.${i + 1}`, meta);
    return e && { key: `scene${i + 1}`, title, paras: [pairWords(e.body, lead[0], lead[1])] };
  }).filter(Boolean);
  return {
    ...base,
    good: base.good.map((s) => withMore(s, relation, GOOD_MORE)),
    rub: base.rub.map((s) => withMore(s, relation, RUB_MORE)),
    tip: base.tip + tipMore(base.type, relation, rel),
    roles, overview, pillars, wuxing, wuxingNotes, gods, sections, scenes, luck, weeks,
    me: { gan: dm.gan, zhi: dm.zhi, el: elMe, picture: STEM_PICTURE[dm.gan], geju: me.geju.name },
    ta: { gan: dt.gan, zhi: dt.zhi, el: elTa, picture: STEM_PICTURE[dt.gan], geju: ta.geju.name },
    hourOk,
  };
}

// 付费按钮上的字数：页面上读得到的正文，不含表格、条形图和依据。其他商品也是按汉字数。
const han = (s) => (String(s || "").match(/[一-鿿]/g) || []).length;
export function pairChars(d) {
  const bits = [d.roles.care.text, d.roles.lead.text, ...d.good, ...d.rub, d.tip, ...d.wuxingNotes, ...d.luck.now, ...d.sections.flatMap((s) => s.paras), ...(d.scenes || []).flatMap((s) => s.paras)];
  return bits.reduce((n, x) => n + han(x), 0);
}

// 没付款时只留前几段各一句，不带谁是谁、依据、大运和每一节的后文。
// 一句取到句号为止，不在分号处断：第一章开头“TA 是戊土，像高山城墙；你是壬水，像江河大海。”断成半句，免费的人读到的就缺一半。
const firstSentence = (text) => (String(text || "").trim().match(/^[^。！？]*[。！？]?/)?.[0] || "").slice(0, 60);
export function pairPeek(detail) {
  const lines = [];
  const size = { pair: detail?.roles ? pairChars(detail) : 0 };
  for (const s of detail?.sections || []) {
    for (const p of s.paras || []) {
      if (typeof p !== "string" || !p.trim()) continue;
      lines.push(firstSentence(p));
      if (lines.length >= 3) return { lines, size };
    }
  }
  return { lines, size };
}
