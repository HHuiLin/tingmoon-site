// 付费内容模块登记表。只在服务器上运行（functions/api/content/[module].js 引用），不会发到网站上。
// 以后加新的付费分析（合婚、流月、事业详批……），在这里登记一个模块就行：
//   key：网址里的名字 /api/content/<key>
//   title：给客户看的名字
//   cost：解锁一张命盘要扣几次额度（额度套餐和价格在 paid/account.js 的 PACKS）
//   free：免费模块，不扣额度（开放登录后仍要先登录）
//   build(rep, sex, chart)：根据命盘生成完整内容，返回 JSON（chart 是浏览器发来、检查过的命盘）

import { themesFull, sceneOne } from "./themes-full.js";

export const MODULES = {
  themes: {
    title: "四个生活主题 · 完整版",
    cost: 1,
    build: themesFull,
  },
  // 免费：不顺的时候选一种难事，看你最常用的几种想法怎么说。文字放在服务器上，页面源代码里看不到；
  // 每张命盘只让选一次是页面上限制的，懂技术的人能多请求几次拿到其余几种，以后可以按账号和 chartKey 限次
  scene: {
    title: "不顺的时候 · 选一种难事",
    free: true,
    build: sceneOne,
  },
};
