import { GAN, ZHI, CANGGAN, shishenOf, dayNumber, liunianGz } from "../engine/bazi-core.js";
import { ganEl, zhiEl, SHENG, KE, showShishen } from "../engine/report.js";
import { godVoices, heWith, chongWith, GOD_ORDER } from "../engine/themes.js";
import { shenshaAll } from "../engine/shensha.js";
import { pairMatch, dayRelation, yongshenComplement, yongJi, elementPower } from "../engine/pair.js";
import { firstSay } from "./peek.js";
import { contentEntry } from "./content/index.js";

const pairWords = (body, first, second) => gap(body.replace(/\{[XA]\}/g, first).replace(/\{[YB]\}/g, second));
const pairEntry = (id, meta) => contentEntry(id, { preview: Boolean(meta && meta.preview) });
function dedupe(paras) {
  const seen = new Set();
  return paras.map((p) => (p.match(/[^。]+。?/g) || []).filter((s) => {
    const k = s.trim();
    if (k.length >= 8 && seen.has(k)) return false;
    seen.add(k);
    return true;
  }).join("")).filter(Boolean);
}
const SCENE_TITLE = {
  lover: ["有分歧之后", "共同的资金和花费", "各自的空间和家务", "见家人和以后的安排"],
  family: ["家里的事谁拿主意", "照顾和起居的分工", "有不同意见之后", "长大或变老之后"],
  friend: ["约见和不约见", "意见不同时", "帮忙和借用资金", "一方忙起来或换了地方"],
  work: ["分工和功劳", "反馈怎么给", "汇报和决定权", "项目结束之后"],
};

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

const DAYZHI_TEXT = {
  合: "你们的日支相合，过日子的节奏容易合拍，很多事不用多说。",
  冲: "你们的日支相冲，作息、习惯和处理事情的节奏差别大，也能互相带动。",
  半合: "你们的日支同属一个三合局，像有个共同的方向，遇到事常常想到一块去。",
  刑: "你们的日支相刑，同一句话，两个人听起来的分量可能不同，说话时可以多补一句自己的意思。",
  害: "你们的日支相害，表面上没事，心里容易悄悄在意对方的小举动，有话早点说出来比较好。",
  破: "你们的日支相破，安排好的事容易被小变动打乱，相处里需要多一点弹性。",
  同: "你们的日支五行相同，生活习惯和脾气很像，懂彼此，也会有一样的盲处。",
  生: "你们的日支之间是互相养着的关系，没有明显的合与冲，日常相处平稳，感觉主要看性格。",
  管: "你们的日支之间没有明显的合与冲，日常相处平稳，感觉主要看性格；偶尔有一方更想定规矩。",
};
const PILLAR_NAME = { year: "年柱", month: "月柱", hour: "时柱" };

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
    near: "配合顺手，要对齐的事可以放在这几天。", moreNear: "配合顺的时候多，要对齐的事可以放在这一周。", rub: "容易在做法上有分歧，要紧的决定换到旁边的日子。", moreRub: "有分歧的时候多，要紧的决定先缓一缓。",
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

export function weeksPeek(weeks) {
  return (weeks || []).slice(0, 3).map((w) => ({ label: w.label, read: firstSay(w.read) }));
}

const REASON_ORDER = ["sheng", "bu", "yin", "qiang"];
const fillIn = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
function careReasons(x, y, dx, dy, help) {
  const god = (from, to) => showShishen(shishenOf(GAN.indexOf(from), GAN.indexOf(to)));
  const list = [];
  if (dayRelation(x.me, y.me) === "iCare") list.push({ k: "sheng", w: 2.5, v: { xEl: x.me, yEl: y.me, yGod: god(dy.gan, dx.gan) } });
  const zGan = CANGGAN[dx.zhi][0], zGod = god(dy.gan, zGan);
  if (["正印", "偏印"].includes(zGod)) list.push({ k: "yin", w: 1, v: { xZhi: dx.zhi, zGan, yGan: dy.gan, zGod } });
  if (help) list.push({ k: "bu", w: help.weight, v: { need: y.xiyong.elements.join("、"), have: help.phrase } });
  if (isStrong(x) && isWeak(y)) list.push({ k: "qiang", w: 1, v: {} });
  return list.sort((a, b) => b.w - a.w || REASON_ORDER.indexOf(a.k) - REASON_ORDER.indexOf(b.k));
}
function careByReason({ me, ta, dm, dt, comp, rk, meta, sum }) {
  const get = (id) => pairEntry(`pair.care2.${id}`, meta);
  const ra = careReasons(me, ta, dm, dt, comp.helpB), rb = careReasons(ta, me, dt, dm, comp.helpA);
  const sa = ra.reduce((n, r) => n + r.w, 0), sb = rb.reduce((n, r) => n + r.w, 0);
  if (sa !== sum[0] || sb !== sum[1]) throw new Error("谁照顾谁：原因的分数和 careMe、careTa 对不上");
  const names = (xIsMe) => (xIsMe ? { X: "你", Y: "TA" } : { X: "TA", Y: "你" });
  const why = (r, xIsMe) => { const e = get(`why.${r.k}`); return e && fillIn(e.body, { ...r.v, ...names(xIsMe) }); };
  let parts;
  if (!ra.length && !rb.length) {
    const same = me.me === ta.me ? `你们的日主都是${me.me}` : `你们的日主${me.me}和${ta.me}互不相生`;
    parts = [get("none") && fillIn(get("none").body, { sameOrNot: same }), get(`none.${rk}`)?.body];
  } else if (sa === sb) {
    const m = get("mutual");
    parts = [m && fillIn(m.body, { xWhy: why(ra[0], true), yWhy: why(rb[0], false) }), get(`mutual.${rk}`)?.body];
  } else {
    const xIsMe = sa > sb, main = (xIsMe ? ra : rb)[0], other = (xIsMe ? rb : ra)[0];
    const v = { ...main.v, ...names(xIsMe) }, core = get(`core.${main.k}`), scene = get(`scene.${main.k}.${rk}`);
    parts = [core && fillIn(core.body, v), scene && fillIn(scene.body, v)];
    if (other) { const l = get("light"), w = why(other, !xIsMe); parts.push(l && w && fillIn(l.body, { yWhy: w })); }
  }
  return parts.every(Boolean) ? gap(parts.join("")) : null;
}

const LEVEL = { 3: "很足", 2: "有一些" };
function wuxingByYong(me, ta, meta) {
  const notes = [], told = new Set();
  for (const [a, b, A, B] of [[me, ta, "你", "TA"], [ta, me, "TA", "你"]]) {
    const yj = yongJi(a);
    if (!yj) continue;
    const yong = yj.yong.filter((el) => elementPower(b, el) >= 2).map((el) => ["yong", el, LEVEL[elementPower(b, el)]]);
    const ji = yj.ji.filter((el) => elementPower(b, el) === 3).map((el) => ["ji", el, ""]);
    for (const [kind, el, level] of [...yong, ...ji].slice(0, 2)) {
      const e = pairEntry(`pair.wx2.${kind}.${el}`, meta);
      if (!e) return null;
      const body = told.has(el) ? e.body.slice(0, e.body.indexOf("。") + 1) : e.body;
      told.add(el);
      notes.push(pairWords(fillIn(body, { level }), A, B));
    }
  }
  return notes;
}

function mainPoint({ dm, dt, me, ta, roles, meta }) {
  const rel = ganRel(dm.gan, dt.gan), dr = dayRelation(me.me, ta.me);
  const first = GAN.indexOf(dm.gan) <= GAN.indexOf(dt.gan);
  const get = (k) => pairEntry(`pair.point.${k}`, meta);
  const mine = (who) => who === "a" || who === "a?";
  let k, v = { xGan: first ? dm.gan : dt.gan, yGan: first ? dt.gan : dm.gan, el: me.me };
  if (rel.kind === "合") k = "he";
  else if (rel.kind === "冲") k = "chong";
  else if (dr === "same") k = "same";
  else if (dr === "iCare" || dr === "tCare") {
    if (mine(roles.care.who) !== (dr === "iCare") || roles.care.who === "both") return null;
    k = "sheng";
  } else {
    if (mine(roles.lead.who) !== (dr === "iPush") || roles.lead.who === "both") return null;
    k = "guan";
  }
  const xIsMe = dr === "iCare" || dr === "iPush";
  v = { ...v, X: xIsMe ? "你" : "TA", Y: xIsMe ? "TA" : "你", xEl: xIsMe ? me.me : ta.me, yEl: xIsMe ? ta.me : me.me };
  const e = get(k);
  return e ? gap(fillIn(e.body, v)) : null;
}

export function pairDetail(me, ta, relation = "friend", meta = { a: {}, b: {} }) {
  const base = pairMatch(me, ta, relation);
  const rk = SCENE_TITLE[relation] ? relation : "friend";
  const dm = me.table.find((t) => t.key === "day"), dt = ta.table.find((t) => t.key === "day");
  const elMe = me.me, elTa = ta.me;
  const rel = dayRelation(elMe, elTa);
  const tGod = showShishen(shishenOf(GAN.indexOf(dm.gan), GAN.indexOf(dt.gan)));
  const iGod = showShishen(shishenOf(GAN.indexOf(dt.gan), GAN.indexOf(dm.gan)));
  const dayGanRel = ganRel(dm.gan, dt.gan), dayZhiRel = zhiRel(dm.zhi, dt.zhi);
  const zhiGodOf = (rep, zhi) => showShishen(shishenOf(GAN.indexOf(rep.table.find((t) => t.key === "day").gan), GAN.indexOf(CANGGAN[zhi][0])));
  const tZhiGod = zhiGodOf(me, dt.zhi), iZhiGod = zhiGodOf(ta, dm.zhi);

  let careMe = 0, careTa = 0;
  const careWhy = [];
  if (rel === "iCare") { careMe += 2.5; careWhy.push(`你的日主${elMe}生 TA 的日主${elTa}（${elMe}养着${elTa}）。`); }
  if (rel === "tCare") { careTa += 2.5; careWhy.push(`TA 的日主${elTa}生你的日主${elMe}（${elTa}养着${elMe}）。`); }
  if (["正印", "偏印"].includes(tZhiGod)) { careTa += 1; careWhy.push(`TA 的日支对你来说是${tZhiGod}，日常里 TA 更像照顾你的那一边。`); }
  if (["正印", "偏印"].includes(iZhiGod)) { careMe += 1; careWhy.push(`你的日支对 TA 来说是${iZhiGod}，日常里你更像照顾 TA 的那一边。`); }
  const comp = yongshenComplement(me, ta);
  if (comp.helpA) { careTa += comp.helpA.weight; careWhy.push(`TA 命盘里，你需要的${comp.helpA.phrase}，TA 在补你。`); }
  if (comp.helpB) { careMe += comp.helpB.weight; careWhy.push(`你的命盘里，TA 需要的${comp.helpB.phrase}，你在补 TA。`); }
  if (isStrong(me) && isWeak(ta)) { careMe += 1; careWhy.push("你的命盘力量足，TA 的力量偏弱，你有余力多照顾一点。"); }
  if (isStrong(ta) && isWeak(me)) { careTa += 1; careWhy.push("TA 的命盘力量足，你的力量偏弱，TA 有余力多照顾一点。"); }
  const careWho = careMe - careTa >= 2 ? "a" : careTa - careMe >= 2 ? "b" : careMe > careTa ? "a?" : careTa > careMe ? "b?" : "both";
  const careNew = careByReason({ me, ta, dm, dt, comp, rk, meta, sum: [careMe, careTa] });
  const careText = {
    a: "更多是你在照顾 TA。你在这段关系里是托底的一方，别忘了也让 TA 照顾你一次。",
    "a?": "稍微多一点是你在照顾 TA，但差别不大，两个人都在付出。",
    b: "更多是 TA 在照顾你。TA 在这段关系里是托底的一方，你也可以多主动照顾 TA。",
    "b?": "稍微多一点是 TA 在照顾你，但差别不大，两个人都在付出。",
    both: "你们谁也不是固定的照顾者，谁事情多，谁先歇一下，轮流来。",
  }[careWho];

  let leadMe = 0, leadTa = 0;
  const leadWhy = [];
  if (rel === "iPush") { leadMe += 2; leadWhy.push(`你的日主${elMe}管着 TA 的日主${elTa}。`); }
  if (rel === "tPush") { leadTa += 2; leadWhy.push(`TA 的日主${elTa}管着你的日主${elMe}。`); }
  if (isStrong(me) && !isStrong(ta)) { leadMe += 1; leadWhy.push("你的命盘力量比 TA 足，遇事更有主见。"); }
  if (isStrong(ta) && !isStrong(me)) { leadTa += 1; leadWhy.push("TA 的命盘力量比你足，遇事更有主见。"); }
  const leadWho = leadMe > leadTa ? "a" : leadTa > leadMe ? "b" : "both";
  const leadText = {
    a: leadMe - leadTa >= 2 ? "更常拿主意的是你。TA 习惯跟着你的节奏，你定方向前先问问 TA 的想法。" : "稍微多一点是你拿主意，TA 也有自己的看法，别忘了问。",
    b: leadTa - leadMe >= 2 ? "更常拿主意的是 TA。你习惯跟着 TA 的节奏，想要什么就直接说出来。" : "稍微多一点是 TA 拿主意，你也有自己的看法，别忘了说。",
    both: "谁都能拿主意，没有固定的带头人。遇到大一点的事，可以各说一个办法，再一起选。",
  }[leadWho];

  const who2 = (w) => (w.startsWith("a") ? ["你", "TA"] : ["TA", "你"]);
  const leadE = pairEntry(`pair.lead.${rk}.${leadWho === "both" ? "both" : Math.abs(leadMe - leadTa) >= 2 ? "strong" : "light"}`, meta);
  const roles = {
    care: { who: careWho, text: careNew || careText, why: careWhy },
    lead: { who: leadWho, text: leadE ? pairWords(leadE.body, ...who2(leadWho)) : leadText, why: leadWhy },
    feel: [`TA 是你的${tGod}：在 TA 身边，你容易${GOD_FEEL[tGod]}。`, `你是 TA 的${iGod}：在你身边，TA 容易${GOD_FEEL[iGod]}。`],
    daily: [`日常里，TA 的日支对你来说是${tZhiGod}：和 TA 过日子，你容易${GOD_FEEL[tZhiGod]}。`, `日常里，你的日支对 TA 来说是${iZhiGod}：和你过日子，TA 容易${GOD_FEEL[iZhiGod]}。`],
    tGod, iGod, tZhiGod, iZhiGod,
  };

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

  const LABEL = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
  const hourOk = !me.table[3].unknown && !ta.table[3].unknown;
  const pillars = ["year", "month", "day", "hour"].map((k, i) => {
    const a = me.table[i], b = ta.table[i];
    if (a.unknown || b.unknown) return { key: k, label: LABEL[k], skipped: true, a: a.unknown ? null : a, b: b.unknown ? null : b };
    return { key: k, label: LABEL[k], a, b, ganRel: ganRel(a.gan, b.gan), zhiRel: zhiRel(a.zhi, b.zhi) };
  });

  const wuA = Object.fromEntries(me.wuxing.map((w) => [w.element, w.score])), wuB = Object.fromEntries(ta.wuxing.map((w) => [w.element, w.score]));
  const wuP = [percents(wuA), percents(wuB)], wuT = [tagsOf(wuP[0]), tagsOf(wuP[1])];
  const wuxing = ["木", "火", "土", "金", "水"].map((e) => ({ element: e, a: wuP[0][e], b: wuP[1][e], aTag: wuT[0][e], bTag: wuT[1][e] }));
  const wxNew = wuxingByYong(me, ta, meta);
  const wuxingNotes = wxNew || [];
  if (!wxNew) for (const w of me.wuxing) {
    const o = ta.wuxing.find((x) => x.element === w.element);
    if (w.share < 0.14 && o.share >= 0.21) wuxingNotes.push(`你的${w.element}少，TA 的${w.element}多：TA 在这一块能补上你。`);
    if (o.share < 0.14 && w.share >= 0.21) wuxingNotes.push(`TA 的${w.element}少，你的${w.element}多：你在这一块能补上 TA。`);
  }
  const vA = godVoices(me), vB = godVoices(ta);
  const gA = Object.fromEntries(vA.map((v) => [v.god, v.score])), gB = Object.fromEntries(vB.map((v) => [v.god, v.score]));
  const gP = [percents(gA), percents(gB)], gT = [tagsOf(gP[0]), tagsOf(gP[1])];
  const gods = GOD_ORDER.map((g) => ({ god: g, a: gP[0][g], b: gP[1][g], aTag: gT[0][g], bTag: gT[1][g] }));

  const sections = [];
  const meFirst = GAN.indexOf(dm.gan) <= GAN.indexOf(dt.gan);
  const ganPair = meFirst ? dm.gan + dt.gan : dt.gan + dm.gan;
  const rizhuE = pairEntry(`pair.rizhu2.${ganPair}`, meta);
  sections.push({
    key: "look", title: rizhuE ? "你们各是什么样" : "你们怎么看对方",
    paras: rizhuE ? [pairWords(rizhuE.body, meFirst ? "你" : "TA", meFirst ? "TA" : "你"), mainPoint({ dm, dt, me, ta, roles, meta })].filter(Boolean) : [
      `你的日主是${dm.gan}${elMe}，像${STEM_PICTURE[dm.gan]}；TA 的日主是${dt.gan}${elTa}，像${STEM_PICTURE[dt.gan]}。`,
      ...roles.feel,
    ],
    basis: [`日主：你${dm.gan}，TA ${dt.gan}。`, `两个日主的关系：${dayGanRel.name}。`],
  });

  const zhiA = pairEntry(`pair.zhi.${dm.zhi}`, meta), zhiB = pairEntry(`pair.zhi.${dt.zhi}`, meta), zhiR = pairEntry(`pair.zhirel.${dayZhiRel.kind}.${rk}`, meta);
  const shareZhi = (body, zhi) => gap(body.replace(`{A}的日支是${zhi}`, `你们的日支都是${zhi}`).replaceAll("{A}", "你们"));
  const dayParas = zhiA && zhiB && zhiR
    ? dedupe(dm.zhi === dt.zhi
      ? [shareZhi(zhiA.body, dm.zhi), pairWords(zhiR.body, "你", "TA")]
      : [pairWords(zhiA.body, "你", "TA"), pairWords(zhiB.body, "TA", "你"), pairWords(zhiR.body, "你", "TA")])
    : [DAYZHI_TEXT[dayZhiRel.kind], ...roles.daily];
  const dayBasis = [`日支：你${dm.zhi}，TA ${dt.zhi}，${dayZhiRel.name}。`, "日支看的是日常相处。"];
  const sexMe = meta.a && meta.a.sex, sexTa = meta.b && meta.b.sex;
  if (relation === "lover" && sexMe && sexTa && sexMe !== sexTa) {
    const star = (sex) => (sex === "男" ? ["正财", "偏财"] : ["正官", "七杀"]);
    const bits = [];
    if (star(sexMe).includes(tGod)) { dayParas.push("TA 落在你的伴侣星上。"); bits.push(`你的伴侣星是${tGod}`); }
    if (star(sexTa).includes(iGod)) { dayParas.push("你落在 TA 的伴侣星上。"); bits.push(`TA 的伴侣星是${iGod}`); }
    if (bits.length) dayBasis.push(`男命看财星、女命看官杀。${bits.join("，")}。`);
  }
  sections.push({ key: "day", title: "日常相处（日柱）", paras: dayParas, basis: dayBasis });

  const TITLE = { year: "早年的背景", month: "做事和想法", hour: "对未来的打算" };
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
    const zhuYou = pairEntry(`pair.zhu.${nm}.${gYou}`, meta), zhuTa = pairEntry(`pair.zhu.${nm}.${gTa}`, meta);
    sections.push({
      key: p.key, title: `${TITLE[p.key]}（${nm}）`,
      paras: zhuYou && zhuTa ? dedupe([
        pairWords(zhuYou.body, "你", "TA"),
        gYou === gTa ? `反过来，你的${nm}对 TA 也是${gTa}。` : pairWords(zhuTa.body, "TA", "你"),
      ]) : [
        `TA 的${p.b.gan}对你是${gYou}：你容易${GOD_FEEL[gYou]}。`,
        `你的${p.a.gan}对 TA 是${gTa}：TA 容易${GOD_FEEL[gTa]}。`,
        `TA 的${p.b.zhi}对你是${zYou}：你容易${GOD_FEEL[zYou]}。`,
        `你的${p.a.zhi}对 TA 是${zTa}：TA 容易${GOD_FEEL[zTa]}。`,
      ],
      basis: [`${nm}：你${p.a.gan}${p.a.zhi}，TA ${p.b.gan}${p.b.zhi}。`, `天干：${p.ganRel.name}；地支：${p.zhiRel.name}。`, `天干对你是${gYou}，对 TA 是${gTa}。地支对你是${zYou}，对 TA 是${zTa}。`],
    });
  }

  const shaLines = crossShensha(me, ta, meta.a && meta.a.sex, meta.b && meta.b.sex);
  sections.push({
    key: "sha", title: "命里的缘分记号（神煞）",
    paras: dedupe(shaLines),
    basis: ["只取最常见的查法，当作提示。先看你的记号落在 TA 身上，再看 TA 的记号落在你身上。"],
  });
  const tMe = vA.slice(0, 2), tTa = vB.slice(0, 2);
  const asWho = (who, text) => gap(who === "TA " ? text.replaceAll("你", "TA") : who === "你和 TA " ? text.replaceAll("你", "你们") : text);
  const told = new Set();
  const voice = (who, v, rank) => {
    if (told.has(v.god)) return `${who}${rank}也是${v.god}（${v.tag}）。`;
    told.add(v.god);
    return `${who}${rank}${who === "你和 TA " ? "都" : ""}是${v.god}（${v.tag}）。用得好，${asWho(who, v.good)}。用过头，${asWho(who, v.over)}。`;
  };
  const has = (v, i) => v && (i === 0 || v.score > 0);
  const mindParas = [];
  if (tMe[0].god === tTa[0].god) {
    mindParas.push(voice("你和 TA ", tMe[0], "最重的"));
    if (has(tMe[1], 1) && has(tTa[1], 1) && tMe[1].god === tTa[1].god) mindParas.push(voice("你和 TA ", tMe[1], "其次"));
    else { if (has(tMe[1], 1)) mindParas.push(voice("你", tMe[1], "其次")); if (has(tTa[1], 1)) mindParas.push(voice("TA ", tTa[1], "其次")); }
  } else {
    for (const [who, list] of [["你", tMe], ["TA ", tTa]]) list.forEach((v, i) => { if (has(v, i)) mindParas.push(voice(who, v, i ? "其次" : "最重的")); });
  }
  sections.push({ key: "mind", title: "性格倾向放一起看", paras: mindParas, basis: ["你的两种和 TA 的两种分开看。"] });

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
    const seen = new Set();
    const uniq = out.filter((x) => (seen.has(x.kind) ? false : (seen.add(x.kind), true)));
    return uniq.sort((p, q) => YEAR_ORDER.indexOf(p.type) - YEAR_ORDER.indexOf(q.type) || p.y - q.y).slice(0, 3).sort((p, q) => p.y - q.y).map((x) => x.text);
  })();
  const stepA = stepNew(me, "你", "TA"), stepB = stepNew(ta, "TA", "你");
  const newNow = [stepA, stepB, ...yearNotes].filter(Boolean);
  const luck = {
    now: stepA && stepB ? newNow : oldNow,
    facts: stepA && stepB ? oldNow : [],
    a: me.dayun.map((d) => ({ startAge: d.startAge, gz: d.gz, year: d.startYear ?? (((meta.a && meta.a.birthYear) || 0) + d.startAge), isNow: d.isNow })),
    b: ta.dayun.map((d) => ({ startAge: d.startAge, gz: d.gz, year: d.startYear ?? (((meta.b && meta.b.birthYear) || 0) + d.startAge), isNow: d.isNow })),
  };

  const now = meta.now || (() => { const t = new Date(Date.now() + 8 * 3600e3); return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }; })();
  const weeks = recentWeeks(me, ta, now, relation);
  const more = (who) => (who === "b" || who === "b?" ? ["TA", "你"] : ["你", "TA"]);
  const lead = base.type === "care" ? more(roles.care.who) : base.type === "push" ? more(roles.lead.who) : ["你", "TA"];
  const scenes = SCENE_TITLE[rk].map((title, i) => {
    const e = pairEntry(`pair.scene.${rk}.${base.type}.${i + 1}`, meta);
    return e && { key: `scene${i + 1}`, title, paras: [pairWords(e.body, lead[0], lead[1])] };
  }).filter(Boolean);
  return {
    ...base,
    good: [],
    rub: [],
    tip: base.tip,
    roles, overview, pillars, wuxing, wuxingNotes, gods, sections, scenes, luck, weeks,
    me: { gan: dm.gan, zhi: dm.zhi, el: elMe, picture: STEM_PICTURE[dm.gan], geju: me.geju.name },
    ta: { gan: dt.gan, zhi: dt.zhi, el: elTa, picture: STEM_PICTURE[dt.gan], geju: ta.geju.name },
    hourOk,
  };
}

const han = (s) => (String(s || "").match(/[一-鿿]/g) || []).length;
export function pairChars(d) {
  const bits = [d.roles.care.text, d.roles.lead.text, ...d.good, ...d.rub, d.tip, ...d.wuxingNotes, ...d.luck.now, ...d.sections.flatMap((s) => s.paras), ...(d.scenes || []).flatMap((s) => s.paras)];
  return bits.reduce((n, x) => n + han(x), 0);
}

const sentences = (text) => (String(text || "").match(/[^。！？]+[。！？]?/g) || []).map((s) => s.trim()).filter(Boolean);
const peekable = (t) => han(t) >= 10 && t.length <= 60;
export function pairPeek(detail) {
  const lines = [];
  const size = { pair: detail?.roles ? pairChars(detail) : 0 };
  const titles = [...(detail?.sections || []), ...(detail?.scenes || [])].map((s) => s?.title).filter((t) => typeof t === "string" && t);
  (detail?.sections || []).some((s, si) => (s.paras || []).some((p, pi) => typeof p === "string" && sentences(p).some((t, k) => {
    const opening = si === 0 && pi === 0 && k === 0;
    if (opening || !peekable(t)) return false;
    lines.push(t);
    return lines.length >= 3;
  })));
  return { lines, size, titles };
}
