// 完整命盘的解释文字，只在服务器上。登记在 registry.js，模块名 plate。
// 命盘表、TERMS、VOICES 本来就是免费内容，留在网站上；这里放的是 ¥9.9 卖的解释。
import { VOICES } from "../engine/themes.js";
import { TERMS } from "../engine/terms.js";
import { opensWith } from "../engine/catalog.js";
import { firstSay } from "./peek.js";

const PILLAR_NAME = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
// 某种十神落在某一柱时，这一块生活多出来的样子
const GOD_HERE = {
  比肩: "这一块里同辈多、靠自己，凡事想自己拿主意",
  劫财: "这一块里有竞争、有比较，也有一起拼的伙伴",
  食神: "这一块里有享受、有手艺，日子过得有滋味",
  伤官: "这一块里有才华、有想法，也容易和规矩较劲",
  正财: "这一块里讲实在、讲经营，财富和日子都过得有数",
  偏财: "这一块里机会多、往来多，出手也大方",
  正官: "这一块里讲规矩、讲名声，有人管也有人托付",
  七杀: "这一块里压力大、挑战多，也逼出本事",
  正印: "这一块里有人照顾、有人教，心里有依靠",
  偏印: "这一块里想得深、爱独处，常有独特的看法",
};
// 生辰解析卡片：一个位置一张卡（年干、年支、月干、月支、日柱、时干、时支）
const POS_SAY = {
  "year-gan": "年干看小时候外面看到的家境，和长辈给你的印象。",
  "year-zhi": "年支看家里的根基，和祖辈留给你的东西。",
  "month-gan": "月干看你在外做事、事业上表现出来的样子。",
  "month-zhi": "月支是整张命盘的根，也最能看出你靠什么立足。",
  "day-zhi": "日支是配偶宫，看你最亲近的关系，和中年的日子。",
  "hour-gan": "时干看你对往后的打算，和你与晚辈的关系。",
  "hour-zhi": "时支看晚年的日子，和你留给下一代的东西。",
};
// 命盘里有的神煞：怎么用
const SHA_USE = {
  天乙贵人: "遇到难处别一个人扛，开口求助，往往有人愿意帮。",
  天德贵人: "多行善、多帮人，这份厚道会回到你身上。",
  月德贵人: "待人和气，就是你最好的护身符。",
  太极贵人: "可以给自己留一点读哲学、想大问题的时间。",
  文昌贵人: "适合多读书、多写东西，考试和学习容易出成绩。",
  禄神: "把一门本事练扎实，它会一直养着你。",
  将星: "有机会带人、管事时，不妨接下来。",
  华盖: "独处不是孤僻，给自己留一块安静的地方。",
  驿马: "换城市、出差、远行，常常带来新机会。",
  桃花: "好人缘可以用在工作和交友上，感情里留意分寸。",
  红鸾: "遇到合适的人，可以大方往前走。",
  羊刃: "冲劲用在正事上是魄力，冲之前先缓一秒。",
  魁罡: "有主见是好事，关键时刻也听听别人的话。",
  空亡: "不用太担心，它只是提醒：这一柱对应的人和事，别想当然，多确认一次。",
};
// 四柱之间的合、冲、刑、害、破：每条一句白话
function relText(x) {
  switch (x.kind) {
    case "合": return x.part === "干"
      ? `两个天干互相吸引、绑在一起，各自原本的作用会变弱。合起来有往${x.hua}转化的倾向，${x.huaOk ? `出生月正好属${x.hua}，有真正化成${x.hua}的条件。` : `但出生月不属${x.hua}，多半只合不化。`}`
      : "两个地支互相吸引、合在一起，表示牵绊、合作，关系比较融洽。";
    case "冲": return x.part === "干" ? "两个天干方向相反、互相顶着，表示想法上会来回权衡。" : "方向正好相对，表示变动多，也常带来走动和转机。";
    case "刑": return x.name.includes("自刑") ? "同一个字重复出现，表示对自己要求高、容易想得多。"
      : `互相较劲，叫“${x.sub}”。传统上表示人际上容易有摩擦，多沟通就能化解。`;
    case "害": return "暗中互相牵制，像关系里没说开的小心结。";
    case "破": return "力量较轻的冲撞，表示计划可能要调整，留点余地会更从容。";
    case "三合": return `三个地支合成一股${x.el}的力量，命盘里的${x.el}因此更旺。`;
    case "半合": return `三合局只凑齐两个字，也会聚出一股${x.el}的力量，但比三合弱。`;
    case "三会": return `同一个季节的三个字会齐，${x.el}的力量非常集中。`;
    default: return "";
  }
}
// 每条关系后面再接一句：落到生活里可以怎么做。涉及日柱时，多半和你自己、伴侣有关
function relTip(x) {
  const me = x.where.includes("日");
  switch (x.kind) {
    case "合": case "三合": case "半合": case "三会":
      return me ? "牵到日柱，说明你和身边亲近的人缘分深，值得好好珍惜。" : "这股合力是助力，相关的人和事容易互相成全。";
    case "冲": return me ? "冲到日柱，你自己或亲密关系里节奏多变，变的时候先稳住自己，再一起商量。" : "变动不全是坏事，很多转机就藏在变动里，留一点弹性就好。";
    case "刑": return "遇到摩擦时，先把话说开，比憋着强。";
    case "害": return "心里有疙瘩时，早点说出来，小结就不会变大。";
    case "破": return "做计划时多留一条后路，变了也不慌。";
    default: return "";
  }
}

const TEXT = {
  cardLead: "每个位置一张卡：先看它落了哪种十神，再看这一块生活因此多出来的样子。天干是露在外面的，地支里主要藏着的那个字是里面的。",
  shaLead: "神煞是古人归纳的记号，当作性格和运势的提示看。落在哪一柱，就和那一柱对应的人生阶段、身边的人更有关。",
  shaNone: "常见的 14 个神煞，你的命盘里都没有。这不是坏事，说明命盘比较“素”，更看五行和十神本身。",
  relLead: "只看四柱之间，不含大运、流年。",
  noGan: "四柱天干之间没有相合或相冲。",
  noZhi: "四柱地支之间没有合、冲、刑、害、破。",
};

function peekLines(rep) {
  const lines = [];
  // 神煞和干支关系先写：免费页已经讲过十神，这两样是另一层。
  for (const t of rep.table) {
    if (t.unknown) continue;
    const n = (t.shensha || []).find((x) => SHA_USE[x]);
    if (n) { lines.push(`${n}：${SHA_USE[n]}`); break; }
  }
  if (rep.ganzhi[0]) lines.push(relText(rep.ganzhi[0]));
  for (const t of rep.table) {
    if (t.unknown || t.key === "day") continue;
    const say = POS_SAY[t.key + "-gan"];
    if (say && GOD_HERE[t.shishen]) { lines.push(`${say}${GOD_HERE[t.shishen]}。`); break; }
  }
  for (const t of rep.table) {
    if (t.unknown) continue;
    const say = POS_SAY[t.key + "-zhi"], god = t.cangShishen[0];
    if (say && GOD_HERE[god]) { lines.push(`${say}${GOD_HERE[god]}。`); break; }
  }
  return lines.filter(Boolean).map(firstSay).filter(Boolean);
}

export function plateFull(rep) {
  const cards = [];
  for (const t of rep.table) {
    if (t.unknown) continue;
    const name = PILLAR_NAME[t.key];
    const card = (key, label, gz, el, god) => cards.push({ key, name: label, gz, el, god, say: POS_SAY[key], here: GOD_HERE[god] });
    if (t.key !== "day") card(t.key + "-gan", name.replace("柱", "干"), t.gan, t.ganEl, t.shishen);
    card(t.key + "-zhi", name.replace("柱", "支"), t.zhi, t.zhiEl, t.cangShishen[0]);
  }
  const at = {};
  for (const t of rep.table) if (!t.unknown) for (const n of t.shensha || []) (at[n] ||= []).push(PILLAR_NAME[t.key]);
  const unknown = rep.table.filter((t) => t.unknown).map((t) => PILLAR_NAME[t.key]);
  return {
    dayGan: rep.table.find((t) => t.key === "day").gan,
    cards,
    sha: Object.keys(at).map((name) => ({ name, at: at[name], use: SHA_USE[name] })),
    rels: (rep.ganzhi || []).map((x) => ({ part: x.part, kind: x.kind, name: x.name, where: x.where, near: x.near, text: relText(x), tip: relTip(x) })),
    text: { ...TEXT, unknown: unknown.length ? `不知道出生时间，${unknown.join("、")}空着，对应的两张卡没有。` : "" },
    lines: peekLines(rep),
  };
}

// 解锁后能读到的字：生辰解析的每张卡（含点开的全文）、神煞、干支关系。上面的命盘表免费，不算。
const han = (s) => (String(s || "").match(/[\u4e00-\u9fff]/g) || []).length;
export function plateChars(full) {
  if (!full?.cards) return 0;
  const bits = ["生辰解析", full.text.cardLead, `日干${full.dayGan}就是你自己，不单列。`, full.text.unknown];
  for (const c of full.cards) {
    const v = VOICES[c.god];
    bits.push(c.name, c.god, TERMS[c.god], c.say, c.here);
    if (v) bits.push(`用得好时，${v.good}；用过头时，${v.over}。`);
  }
  bits.push("你命盘里的神煞");
  if (full.sha.length) {
    bits.push(full.text.shaLead);
    for (const x of full.sha) bits.push(x.name, x.at.join(""), TERMS[x.name], x.use);
  } else bits.push(full.text.shaNone);
  bits.push("干支之间的关系", full.text.relLead);
  for (const part of ["干", "支"]) {
    bits.push(part === "干" ? "天干" : "地支");
    const items = full.rels.filter((x) => x.part === part);
    if (!items.length) bits.push(part === "干" ? full.text.noGan : full.text.noZhi);
    for (const x of items) bits.push(x.kind, x.name, [...x.where].map((c) => c + "柱").join(""), x.near ? "" : "隔着一柱，作用弱一些", x.text, x.tip);
  }
  return bits.reduce((n, x) => n + han(x), 0);
}

export const platePeek = (full) => ({ lines: full.lines });
export const plateFor = (full, skus) => (opensWith(new Set(skus), "plate") ? full : platePeek(full));
export const plateSize = (full) => ({ plate: plateChars(full) });
