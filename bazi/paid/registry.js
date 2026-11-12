// 付费内容模块登记表。只在服务器上运行（functions/api/content/[module].js 引用），不会发到网站上。
// 以后加新的付费分析（合盘要用 COSTS.pair、流月、事业详批……），在这里登记一个模块就行：
//   key：网址里的名字 /api/content/<key>
//   title：给客户看的名字
//   cost：解锁一张命盘要扣几次额度；points：用会员积分时扣几分；kind：用哪种次数，bazi 或 pair
//   （套餐、价格和积分价在 paid/account.js 的 PACKS 和 COSTS）
//   trial：只在新设备的前 7 天开放，请求要带设备凭证 holder
//   free：免费模块，不扣额度（开放登录后仍要先登录）；onePick：每张命盘只让选一种；open：不用登录也能看，只用于介绍内容的样章
//   build(rep, sex, chart)：根据命盘生成完整内容，返回 JSON（chart 是浏览器发来、检查过的命盘）
//   forSkus(full, skus)、peek(full)、size(full)：按单次项目开通的模块才有。分别给开通后的内容、没开通时露出的开头、付费按钮上的字数
//   没有 cost 的模块只能按项目开通，没开通时接口回 need: "sku"

import { themesFull, sceneOne, themesFor, themesPeek, paidSize, todayOf } from "./themes-full.js";
import { yearbookSample, yearbookFull, yearbookFor, yearbookPeek, yearbookSize } from "./yearbook.js";
import { plateFull, plateFor, platePeek, plateSize } from "./plate-full.js";
import { lifeFull, lifeFor, lifePeek, lifeSize } from "./life-book.js";
import { dayLine } from "./peek.js";
import { COSTS } from "./account.js";

export const MODULES = {
  dayLine: { title: "日柱第一句", free: true, open: true, build: dayLine },
  // 新用户前 7 天看完整的“今天”。trial：第一次来的日期记在服务器上（paid/sku-pay.js 的 trialOpen），过了 7 天回 need: "sku"
  todayOpen: { title: "今天", free: true, open: true, trial: true, build: (rep, sex, chart, opts) => todayOf(rep, opts) },
  themes: {
    title: "四个生活主题 · 完整版",
    cost: COSTS.themes.credits, points: COSTS.themes.points, kind: COSTS.themes.kind,
    build: themesFull, forSkus: themesFor, peek: themesPeek, size: paidSize,
  },
  plate: { title: "完整命盘", build: plateFull, forSkus: plateFor, peek: platePeek, size: plateSize },
  yearBook: { title: "2027 丁未年书", build: yearbookFull, forSkus: yearbookFor, peek: yearbookPeek, size: yearbookSize },
  life: { title: "一生命书", build: lifeFull, forSkus: lifeFor, peek: lifePeek, size: lifeSize },
  sample: { title: "年书样章", free: true, open: true, build: yearbookSample },
  // 免费：不顺的时候选一种难事，看你最常用的几种想法怎么说。文字放在服务器上，页面源代码里看不到；
  // 每张命盘只让选一次是页面上限制的，懂技术的人能多请求几次拿到其余几种，以后可以按账号和 chartKey 限次
  scene: {
    title: "不顺的时候 · 选一种难事",
    free: true, onePick: true,
    build: sceneOne,
  },
};
