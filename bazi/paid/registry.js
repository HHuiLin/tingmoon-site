// 付费内容模块登记表。只在服务器上运行（functions/api/content/[module].js 引用），不会发到网站上。
// 以后加新的付费分析，在这里登记一个模块就行：
//   key：网址里的名字 /api/content/<key>
//   title：给客户看的名字
//   open：免费，谁都能看（样章、日柱第一句）；trial：免费但只在新设备的前 7 天开放，请求要带设备凭证 holder
//   build(rep, sex, chart)：根据命盘生成完整内容，返回 JSON（chart 是浏览器发来、检查过的命盘）
//   forSkus(full, skus)、peek(full)、size(full)：付费模块都有。分别给开通后的内容、没开通时露出的开头、付费按钮上的字数
//   付费模块没开通时接口回 need: "sku"；价目在 engine/catalog.js

import { themesFull, themesFor, themesPeek, paidSize, todayOf } from "./themes-full.js";
import { yearbookSample, yearbookFull, yearbookFor, yearbookPeek, yearbookSize } from "./yearbook.js";
import { plateFull, plateFor, platePeek, plateSize } from "./plate-full.js";
import { lifeFull, lifeFor, lifePeek, lifeSize } from "./life-book.js";
import { dayLine } from "./peek.js";

export const MODULES = {
  dayLine: { title: "日柱第一句", open: true, build: dayLine },
  // 新用户前 7 天看完整的“今天”。trial：第一次来的日期记在服务器上（paid/sku-pay.js 的 trialOpen），过了 7 天回 need: "sku"
  todayOpen: { title: "今天", open: true, trial: true, build: (rep, sex, chart, opts) => todayOf(rep, opts) },
  themes: { title: "四个生活主题 · 完整版", build: themesFull, forSkus: themesFor, peek: themesPeek, size: paidSize },
  plate: { title: "完整命盘", build: plateFull, forSkus: plateFor, peek: platePeek, size: plateSize },
  yearBook: { title: "2027 丁未年书", build: yearbookFull, forSkus: yearbookFor, peek: yearbookPeek, size: yearbookSize },
  life: { title: "一生命书", build: lifeFull, forSkus: lifeFor, peek: lifePeek, size: lifeSize },
  sample: { title: "年书样章", open: true, build: yearbookSample },
};
