// 素材库：写好的固定文字都放在这个文件夹，只在服务器上，不发到网站。
// 每条 { id, body, src, ok }：id 就是索引，代码按命盘算出 id 取文字，文字里不写判断；ok 是人工审定标记，没审定的不上线。
// 可选 allow：人工放行的词，比如真的在说吃饭的“吃”。
// 加一层素材：在这里登记一项，pick 按命盘返回 { 章节: [id, ...] }。检查规则见 tools/check-content.mjs。
// release 打开后，这一层用到的每个 id 都要有文字且已审定，否则 npm test 不通过。

import { FAMILY_OF, familyStrength } from "../../engine/themes.js";
// id 规则：rizhu.<日柱>；yueling.<日干>.<月支>，喜用段 yueling.xiyong.<月令十神>.<强|弱>，文字里的 {喜用} 由报告填入；
// shishen.<柱>.<十神>；life.<话题>.<分组>，每组三段，段落之间空一行，第一段可以露给 ¥29.9。
import rizhu from "./rizhu.json" with { type: "json" };
import yueling from "./yueling.json" with { type: "json" };
import shishen from "./shishen.json" with { type: "json" };
import life from "./life.json" with { type: "json" };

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
  return out;
}

export const LAYERS = {
  rizhu: {
    title: "60 日柱", entries: rizhu, release: false,
    pick: (rep) => { const d = cell(rep, "day"); return { 日柱: [`rizhu.${d.gan}${d.zhi}`] }; },
  },
  yueling: {
    title: "日干配月令", entries: yueling, release: false,
    pick: (rep) => {
      const d = cell(rep, "day"), m = cell(rep, "month"), s = strength(rep.xiyong.verdict);
      return { 日干配月令: [`yueling.${d.gan}.${m.zhi}`, s === "极端" ? "yueling.xiyong.极端" : `yueling.xiyong.${m.cangShishen[0]}.${s}`] };
    },
  },
  shishen: { title: "十神落四柱", entries: shishen, release: false, pick: pickShishen },
  life: { title: "你的一生", entries: life, release: false, pick: pickLife },
};

const INDEX = new Map(Object.values(LAYERS).flatMap((l) => l.entries.map((e) => [e.id, e])));

// 线上取文字只走这里：没审定的条目当作没有
export const reviewed = (id) => {
  const e = INDEX.get(id);
  return e && e.ok ? e : null;
};
