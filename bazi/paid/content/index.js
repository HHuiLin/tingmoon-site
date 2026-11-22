// 素材库：写好的固定文字都放在这个文件夹，只在服务器上，不发到网站。
// 每条 { id, body, src, ok }：id 就是索引，代码按命盘算出 id 取文字，文字里不写判断；ok 是人工审定标记，没审定的不上线。
// 可选 allow：人工放行的词，比如真的在说吃饭的“吃”。
// 加一层素材：在这里登记一项，pick 按命盘返回 { 章节: [id, ...] }。检查规则见 tools/check-content.mjs。
// release 打开后，这一层用到的每个 id 都要有文字且已审定，否则 npm test 不通过。

import { FAMILY_OF, ageBand as _ageBand, chongWith, familyStrength, gzGods, heWith } from "../../engine/themes.js";
import { KE, ganEl, zhiEl } from "../../engine/report.js";
import { liuyueOf } from "../../engine/luck.js";
import { GAN, ZHI, dayGz } from "../../engine/bazi-core.js";
// id 规则：rizhu.<日柱>；yueling.<日干>.<月支>，喜用段 yueling.xiyong.<月令十神>.<强|弱>，文字里的 {喜用} 由报告填入；
// shishen.<柱>.<十神>；life.<话题>.<分组>，每组三段，段落之间空一行，第一段可以露给 ¥29.9。
import rizhu from "./rizhu.json" with { type: "json" };
import yueling from "./yueling.json" with { type: "json" };
import shishen from "./shishen.json" with { type: "json" };
import life from "./life.json" with { type: "json" };
import month from "./month.json" with { type: "json" };
import yearbook from "./yearbook.json" with { type: "json" };
import elder from "./elder.json" with { type: "json" };
import dayun from "./dayun.json" with { type: "json" };
import zonglun from "./zonglun.json" with { type: "json" };
import today from "./today.json" with { type: "json" };
// 合盘：pair.rizhu.<天干><天干>（两个日主，天干按甲到癸排，{X} 是排前面那位，{Y} 是排后面那位）；
// pair.zhu.<年柱|月柱|时柱>.<十神>（{A} 是看的人，{B} 是被看的人）；
// pair.scene.<关系>.<搭配>.<1|2>（多照顾、多拿主意的搭配里 {X} 是更多做的那一方，{Y} 是另一方）。
import pairRizhu from "./pair-rizhu.json" with { type: "json" };
import pairZhu from "./pair-zhu.json" with { type: "json" };
import pairScene from "./pair-scene.json" with { type: "json" };
// 第二期：pair.zhi.<日支>（{A} 是这个日支的主人）、pair.zhirel.<关系>.<伴侣|朋友|家人|同事>；
// pair.care.<关系>.<strong|light|both>、pair.lead.…（{X} 是照顾得更多、拿主意更多的一方）、pair.wx.<五行>（{A} 缺，{B} 补）；
// pair.step.<十神>.<关系>（{A} 是走这步大运的人，{B} 是另一位）、pair.year.<类型>.<关系>；pair.scene.<关系>.<搭配>.<3|4>。
import pairZhi from "./pair-zhi.json" with { type: "json" };
import pairCare from "./pair-care.json" with { type: "json" };
import pairLuck from "./pair-luck.json" with { type: "json" };
import pairScene2 from "./pair-scene2.json" with { type: "json" };
// 第三期（2026-11-20，待审）：谁照顾谁按真实原因取文字，pair.care2.core.<sheng|yin|bu|qiang>、pair.care2.scene.<原因>.<关系>、
// pair.care2.none|mutual(.<关系>)、pair.care2.why.<原因>、pair.care2.light（{X} 是照顾得多的一方，其余花括号由代码按命盘填）；
// 五行改用喜用来算，pair.wx2.yong.<五行>（{A} 喜这一行，{B} 有）、pair.wx2.ji.<五行>（{A} 不喜，{B} 很足）；
// pair.point.<he|chong|same|sheng|guan>：“你们各是什么样”最后一句，这一对最主要的一处（{X} 是生的、管的那一方）；
// pair.rizhu2.<天干><天干>：日主搭配新版，不写难处和建议（{X} 是天干排前面那位）。
import pairReason from "./pair-reason.json" with { type: "json" };

const cell = (rep, key) => rep.table.find((t) => t.key === key);
const known = (t) => t && !t.unknown;
const POS = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
const strength = (v) => (v === "极端" ? "极端" : /强/.test(v) ? "强" : "弱");
const mergeSelf = (f) => (f === "比劫" || f === "印" ? "比劫或印" : f);

function pickShishen(rep) {
  const ids = new Set();
  for (const t of rep.table) {
    if (!known(t)) continue;
    if (t.key !== "day") ids.add(`shishen.${POS[t.key]}.${t.shishen}`);
    ids.add(`shishen.${POS[t.key]}.${t.cangShishen[0]}`);
  }
  return { 十神落四柱: [...ids] };
}

function pickLife(rep, { age } = {}) {
  const fam = familyStrength(rep);
  const year = cell(rep, "year"), month = cell(rep, "month"), hour = cell(rep, "hour");
  const yin = fam.印.score, shi = fam.食伤.score;
  const study = yin - shi >= 1 ? "印重" : shi - yin >= 1 ? "食伤重" : yin + shi >= 4 ? "都多，接近" : "都不多，接近";
  const near = [year, month].flatMap((t) => [FAMILY_OF[t.shishen], FAMILY_OF[t.cangShishen[0]]]);
  const hasYin = near.includes("印"), hasCai = near.includes("财");
  const parents = hasYin && hasCai ? "印和财都有" : hasYin ? "有印，没有财" : hasCai ? "有财，没有印" : "都没有";
  const bj = fam.比劫;
  const midFriend = bj.tou.length ? "适中，透干" : "适中，只藏";
  const friend = rep.xiyong.verdict === "极端" ? midFriend
    : bj.level === "少" || bj.level === "无" ? "少"
    : bj.level === "适中" ? midFriend
    : bj.fav ? "多，是喜用" : "多，不是喜用";
  const wx = [...rep.wuxing].sort((a, b) => b.share - a.share);
  const body = wx[0].element !== "土" ? wx[0].element : ["火", "木"].includes(wx[1].element) ? "土，其次火或木" : "土，其次金或水";
  const out = {
    童年和家庭: [`life.童年和家庭.${FAMILY_OF[year.shishen]}`],
    学业: [`life.学业.${study}`],
    父母: [`life.父母.${parents}`],
    朋友: [`life.朋友.${friend}`],
    身心节律: [`life.身心节律.${body}`],
  };
  if (known(hour)) {
    const g = mergeSelf(FAMILY_OF[hour.shishen]);
    out.晚年 = [`life.晚年.${g}`];
    if (age === undefined || age >= 18) out.子女 = [`life.子女.${g}`];
  }
  const dayFam = FAMILY_OF[cell(rep, "day").cangShishen[0]];
  if (age === undefined || age >= 18) out.伴侣 = [`life.伴侣.${dayFam}`];
  else {
    out.学校和老师 = [`life.学校和老师.${FAMILY_OF[month.cangShishen[0]]}`];
    out.心事 = [`life.心事.${dayFam}`];
  }
  return out;
}

// 八步大运：主体按干神和支神取，最后一段按支神和这步大运中点的年龄段取。
function pickDayun(rep) {
  const day = cell(rep, "day");
  return { 一生的路: rep.dayun.flatMap((d) => {
    const [g, z] = gzGods(day.gan, d.gz);
    const mid = d.startAge + 5;
    const band = mid < 18 ? "少年" : mid >= 60 ? "长者" : "成年";
    return [`dayun.${g}.${z}`, `dayun.tail.${band}.${z}`];
  }) };
}

// 2027 丁未年的 12 个月。成年版（18–59 岁）读 month 和 yearbook 两层，长者版（60 岁及以上）读 elder 的两层，
// id 前面多一个 elder.，十神的取法和成年版一样。关键节点、年初页和每年一问两版共用。少年没有年书。
const BOOK_YEAR = 2027;
const adult = (ctx) => ctx?.age === undefined || (ctx.age >= 18 && ctx.age < 60);
const old = (ctx) => ctx?.age >= 60;
const elderPart = (p) => elder.filter((e) => e.id.startsWith(p));
// 长者版只给写到“工作”“主业”的几组另写了每月一句，其余沿用成年版的
const ELDER_ONE = new Set(elderPart("elder.month.").filter((e) => e.id.endsWith(".one")).map((e) => e.id));
export const monthOneId = (pre, base) => (ELDER_ONE.has(`${pre}${base}.one`) ? `${pre}${base}.one` : `${base}.one`);
function bookMonths(rep) {
  const day = cell(rep, "day");
  const fav = rep.xiyong.elements;
  return liuyueOf(BOOK_YEAR).map(({ gz }) => {
    const [gan, zhi] = gzGods(day.gan, gz);
    const hits = [ganEl(gz[0]), zhiEl(gz[1])].filter((e) => fav.includes(e)).length;
    return { gz, gan, zhi, hits };
  });
}
const BLOCK_KEYS = ["one", "career", "wealth", "love", "health"];
function pickMonths(rep, ctx) {
  if (!adult(ctx)) return {};
  return { "12 个月": bookMonths(rep).flatMap((m) => BLOCK_KEYS.map((b) => `month.${m.zhi}.${m.gan}.${b}`)) };
}
function pickElderMonths(rep, ctx) {
  if (!old(ctx)) return {};
  return { "12 个月": bookMonths(rep).flatMap((m) => {
    const base = `month.${m.zhi}.${m.gan}`;
    const one = monthOneId("elder.", base);
    return [...(one.startsWith("elder.") ? [one] : []), ...BLOCK_KEYS.slice(1).map((b) => `elder.${base}.${b}`)];
  }) };
}

// 关键节点读 4 段：2 段变动，2 段助力。一本里同一段不出现两次。
function pickNodes(rep) {
  const list = bookMonths(rep);
  const day = cell(rep, "day"), mz = cell(rep, "month").zhi, yz = cell(rep, "year").zhi;
  const clash = (m) => ganEl(m.gz[0]) !== ganEl(day.gan) && (KE[ganEl(m.gz[0])] === ganEl(day.gan) || KE[ganEl(day.gan)] === ganEl(m.gz[0])) && chongWith(m.gz[1], day.zhi);
  const CHANGE = [["反吟", clash], ["伏吟", (m) => m.gz === day.gan + day.zhi], ["冲日", (m) => chongWith(m.gz[1], day.zhi)], ["冲月", (m) => chongWith(m.gz[1], mz)], ["冲年", (m) => chongWith(m.gz[1], yz)]];
  const used = new Set(), ids = [], picks = [];
  const take = (id, ...months) => { ids.push(id); picks.push({ id, months: months.map((m) => m.gz) }); months.forEach((m) => used.add(m.gz)); };
  const free = (m) => !used.has(m.gz);
  for (const [kind, hit] of CHANGE) {
    for (const m of list) {
      if (ids.length >= 2 || !free(m) || !hit(m)) continue;
      const id = kind === "冲年" ? "yb.node.冲年" : `yb.node.${kind}.${m.hits ? "喜" : "忌"}`;
      if (!ids.includes(id)) take(id, m);
    }
  }
  const help = () => ids.filter((x) => /连续|顺手|合日|合月|平稳/.test(x)).length;
  list.forEach((m, i) => {
    const next = list[i + 1];
    if (help() < 2 && next && free(m) && free(next) && m.hits === 2 && next.hits === 2) {
      const id = `yb.node.连续.${FAMILY_OF[m.zhi]}`;
      if (!ids.includes(id)) take(id, m, next);
    }
  });
  const ONE = [["yb.node.顺手", (m) => m.hits === 2], ["yb.node.合日", (m) => heWith(m.gz[1], day.zhi)], ["yb.node.合月", (m) => heWith(m.gz[1], mz)], ["yb.node.平稳", () => true]];
  for (const [id, hit] of ONE) {
    if (help() >= 2 || ids.includes(id)) continue;
    const m = list.find((x) => free(x) && hit(x));
    if (m) take(id, m);
  }
  return picks;
}
export const bookNodes = pickNodes;

// 全年总论和这一年在这步大运里：两版取法相同，pre 是 "" 或 "elder."
function bookCore(rep, pre) {
  const day = cell(rep, "day");
  const yearFam = FAMILY_OF[gzGods(day.gan, "丁未")[1]];
  const out = { 全年总论: [`${pre}yb.year.${day.gan}`, `${pre}yb.strength.${rep.xiyong.verdict}`] };
  if (rep.nowStep) {
    const stepFam = FAMILY_OF[gzGods(day.gan, rep.nowStep.gz)[1]];
    // 这步大运整体怎么样在一生命书和大运页上讲；年书只读“这一年在这步大运里”，不讲第二遍（yb.decade 留在素材库里不读）
    out.这一年在这步大运里 = [`${pre}yb.pair.${stepFam}.${yearFam}`];
  }
  return out;
}
const JQ_IDS = [...ZHI].map((z) => `yb.jq.${z}`);
export function pickBook(rep, ctx) {
  if (!adult(ctx)) return {};
  const day = cell(rep, "day");
  return { ...bookCore(rep, ""), 关键节点: pickNodes(rep).map((x) => x.id), 年初年中年底: ["yb.page.年初", "yb.page.年中", "yb.page.年底", `yb.ask.${day.gan}`], 节气: JQ_IDS };
}
function pickElderBook(rep, ctx) {
  if (!old(ctx)) return {};
  return { ...bookCore(rep, "elder."), 年中年底: ["elder.yb.page.年中", "elder.yb.page.年底"] };
}
// 整本用：这个年龄读哪一版（pre）和两章的 id
export const bookPrefix = (ctx) => (old(ctx) ? "elder." : "");
export function bookIds(rep, ctx) {
  const pre = bookPrefix(ctx);
  return { pre, ...bookCore(rep, pre) };
}

// 今天：一候、干神配支神、一年每天一问。全年读的部分不比重合；干神支神另按同一周比。审定后把 TODAY_RELEASE 打开。
const TODAY_RELEASE = true;
const todayPart = (p) => today.filter((e) => e.id.startsWith(p));
const allIds = (p) => () => ({ 全年: todayPart(p).map((e) => e.id) });
const GZ60 = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12]);
const WEEK_2027 = Array.from({ length: 7 }, (_, i) => dayGz(2027, 2, 4 + i));
function pickTodayGod(rep) {
  const dayGan = cell(rep, "day").gan;
  const ids = (list) => [...new Set(list.map((gz) => `today.god.${gzGods(dayGan, gz).join(".")}`))];
  return { 全年: ids(GZ60), 同一周: ids(WEEK_2027) };
}

// 合盘三层：第一期，2026-11-14 审定，133 条 ok 都是 true，release 已打开：每条都要有文字且已审定。
// 以后新加的条目先写 ok: false；有一条没审定，检查脚本就不通过，这时关掉 release 或补审。
// 这三层要两个人的盘才能选，这里用“全取”登记，检查脚本只查用词、标签和整段重复。
const PAIR_RELEASE = true;
const pairAll = (rows) => () => ({ 全部: rows.map((e) => e.id) });

export const LAYERS = {
  pairRizhu: { title: "合盘 · 日主搭配", entries: pairRizhu, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairRizhu) },
  pairZhu: { title: "合盘 · 三柱十神", entries: pairZhu, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairZhu) },
  pairScene: { title: "合盘 · 相处场景", entries: pairScene, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairScene) },
  // 第二期四层：2026-11-14 审定，185 条 ok 都是 true，release 已打开。以后新加的条目先写 ok: false，再关掉这一层的 release 或补审。
  pairZhi: { title: "合盘 · 日支", entries: pairZhi, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairZhi) },
  pairCare: { title: "合盘 · 分工和五行", entries: pairCare, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairCare) },
  pairLuck: { title: "合盘 · 大运和流年", entries: pairLuck, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairLuck) },
  pairScene2: { title: "合盘 · 相处场景（后两个）", entries: pairScene2, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairScene2) },
  // 第三期：2026-11-20 审定，105 条 ok 都是 true，release 已打开。线上用这一层替代 pair.care、pair.wx、pair.rizhu 的对应文字
  pairReason: { title: "合盘 · 照顾的原因、喜用五行和日主新版", entries: pairReason, release: PAIR_RELEASE, fixed: ["全部"], pick: pairAll(pairReason) },
  rizhu: {
    title: "60 日柱", entries: rizhu, release: true,
    pick: (rep) => { const d = cell(rep, "day"); return { 日柱: [`rizhu.${d.gan}${d.zhi}`] }; },
  },
  yueling: {
    title: "日干配月令", entries: yueling, release: true,
    pick: (rep) => {
      const d = cell(rep, "day"), m = cell(rep, "month"), s = strength(rep.xiyong.verdict);
      return { 日干配月令: [`yueling.${d.gan}.${m.zhi}`, s === "极端" ? "yueling.xiyong.极端" : `yueling.xiyong.${m.cangShishen[0]}.${s}`] };
    },
  },
  shishen: { title: "十神落四柱", entries: shishen, release: true, pick: pickShishen },
  life: { title: "你的一生", entries: life, release: true, pick: pickLife },
  dayun: { title: "一生的路", entries: dayun, release: true, pick: pickDayun },
  zonglun: { title: "一生总论", entries: zonglun, release: true, pick: (rep) => ({ 一生总论: [`zonglun.${rep.geju.god}`] }) },
  month: { title: "年书流月", entries: month, release: true, noSeason: true, pick: pickMonths },
  yearbook: { title: "年书其余章节", entries: yearbook, release: true, fixed: ["年初年中年底", "节气"], pick: pickBook },
  elderMonth: { title: "年书流月 · 长者版", entries: elderPart("elder.month."), release: true, noSeason: true, pick: pickElderMonths },
  elderBook: { title: "年书其余章节 · 长者版", entries: elderPart("elder.yb."), release: true, fixed: ["年中年底"], pick: pickElderBook },
  todayHou: { title: "今天 · 七十二候", entries: todayPart("today.hou."), release: TODAY_RELEASE, fixed: ["全年"], pick: allIds("today.hou.") },
  todayGod: { title: "今天 · 干神配支神", entries: todayPart("today.god."), release: TODAY_RELEASE, noSeason: true, fixed: ["全年"], pick: pickTodayGod },
  todayAsk: { title: "今天 · 每天一问", entries: todayPart("today.ask."), release: TODAY_RELEASE, fixed: ["全年"], pick: allIds("today.ask.") },
};

const INDEX = new Map(Object.values(LAYERS).flatMap((l) => l.entries.map((e) => [e.id, e])));

// 线上取文字只走这里：没审定的条目当作没有。preview 只在本机预览时打开。
export const contentEntry = (id, { preview = false } = {}) => {
  const e = INDEX.get(id);
  return e && (e.ok || preview) ? e : null;
};
export const reviewed = (id) => contentEntry(id);
