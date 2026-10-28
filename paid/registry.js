// 付费内容模块登记表。只在服务器上运行（functions/api/content/[module].js 引用），不会发到网站上。
// 以后加新的付费分析（合婚、流月、事业详批……），在这里登记一个模块就行：
//   key：网址里的名字 /api/content/<key>
//   title：给客户看的名字
//   price：单次购买价格（分），还没定价时留空
//   member：会员能不能看
//   build(rep, sex, chart)：根据命盘生成完整内容，返回 JSON（chart 是浏览器发来、检查过的命盘）

import { themesFull } from "./themes-full.js";

export const MODULES = {
  themes: {
    title: "四个生活主题 · 完整版",
    price: null,
    member: true,
    build: themesFull,
  },
};
