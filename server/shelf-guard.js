// 书房发言的“机器先看一遍”：不联网、不调 AI，只做规则。
// verdict：ok 直接上架；hold 拿不准，进“待看”等我；reject 直接退回并说原因。
// 以后要接 AI 初审，就在 screen() 末尾再多一道，其余不用动。
// 只在服务器上运行。

import { BOOKS } from "./shelf-books.js";

export const LIMITS = { note: [6, 140], comment: [2, 300], nick: [2, 12] };

// 内置只放最明显的广告、引流、赌博、色情词；正式公开前，请把专业的敏感词表放进环境变量 SHELF_BAD_WORDS（逗号分隔），这里不替代它
const BASE_BAD = ["博彩", "赌场", "六合彩", "约炮", "裸聊", "色情", "代孕", "办证", "刷单", "兼职日赚", "日赚", "贷款", "套现", "加群", "免费领", "点击领取", "扫码", "优惠券"];
const CONTACT = [
  /https?:\/\//i, /www\./i, /[a-z0-9-]+\.(com|cn|net|top|cc|xyz|vip|me)\b/i,
  /(微信|薇信|威信|v信|vx|wechat|weixin|qq|扣扣|企鹅|tg|telegram|电报|加我|私聊|私信我|联系我)/i,
  /\d{7,}/, /[\w.+-]+@[\w-]+\.[\w.]+/,
];

export const squish = (s) => String(s ?? "").normalize("NFKC").replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁠﻿]/g, "").replace(/\s+/g, " ").trim();
export const size = (s) => Array.from(s).length;

function badWords(env) {
  const extra = String(env?.SHELF_BAD_WORDS || "").split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
  return [...BASE_BAD, ...extra];
}

// 内容一眼不像人话：同一个字刷屏、一个字占大半、全是标点
function junk(text) {
  const chars = Array.from(text);
  if (/(.)\1{5,}/u.test(text)) return "重复刷屏";
  const counts = new Map();
  for (const c of chars) counts.set(c, (counts.get(c) || 0) + 1);
  if (chars.length >= 8 && Math.max(...counts.values()) / chars.length > 0.6) return "重复刷屏";
  if (!/[\p{L}\p{N}]/u.test(text)) return "没有文字";
  return null;
}

// kind：note 读后感 / comment 讨论 / nick 昵称
export function screen(kind, raw, env) {
  const text = squish(raw);
  const [min, max] = LIMITS[kind];
  const n = size(text);
  if (n < min) return { verdict: "reject", error: kind === "nick" ? `昵称至少 ${min} 个字` : `至少写 ${min} 个字` };
  if (n > max) return { verdict: "reject", error: kind === "nick" ? `昵称最多 ${max} 个字` : `最多 ${max} 个字，精简一下` };
  const j = junk(text);
  if (j) return { verdict: "reject", error: j === "没有文字" ? "写点文字吧" : "这条看起来是在刷屏，换个写法" };
  const lower = text.toLowerCase();
  const bad = badWords(env).find((w) => lower.includes(w.toLowerCase()));
  if (bad) return kind === "nick" ? { verdict: "reject", error: "这个昵称不能用" } : { verdict: "hold", text, reason: "命中词：" + bad };
  const hit = CONTACT.find((re) => re.test(text));
  if (hit) return kind === "nick" ? { verdict: "reject", error: "昵称里不要放网址或联系方式" } : { verdict: "hold", text, reason: "疑似广告或留联系方式" };
  return { verdict: "ok", text };
}

// 只认书单里有的书（书单抄在 shelf-books.js，见 tools/sync-shelf-books.mjs）：不然谁都能随便造一个书号灌数据
export const bookIdOk = (s) => typeof s === "string" && Object.hasOwn(BOOKS, s);
export const targetOk = (s) => typeof s === "string" && /^[nc]:[0-9a-f-]{36}$/.test(s);
