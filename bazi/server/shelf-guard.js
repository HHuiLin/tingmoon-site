import { BOOKS } from "./shelf-books.js";

export const LIMITS = { note: [6, 140], comment: [2, 300], nick: [2, 12] };

const BUILTIN_BAD_WORDS = ["博彩", "赌场", "六合彩", "约炮", "裸聊", "色情", "代孕", "办证", "刷单", "兼职日赚", "日赚", "贷款", "套现", "加群", "免费领", "点击领取", "扫码", "优惠券"];
const CONTACT = [
  /https?:\/\//i, /www\./i, /[a-z0-9-]+\.(com|cn|net|top|cc|xyz|vip|me)\b/i,
  /(微信|薇信|威信|v信|vx|wechat|weixin|qq|扣扣|企鹅|tg|telegram|电报|加我|私聊|私信我|联系我)/i,
  /\d{7,}/, /[\w.+-]+@[\w-]+\.[\w.]+/,
];

export const squish = (s) => String(s ?? "").normalize("NFC").replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁠﻿]/g, "").replace(/\s+/g, " ").trim();
export const size = (s) => Array.from(s).length;

function badWords(env) {
  const extra = String(env?.SHELF_BAD_WORDS || "").split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
  return [...BUILTIN_BAD_WORDS, ...extra];
}

const SPAM = "这条看起来是在刷屏，换个写法";

function junkMessage(text) {
  const chars = Array.from(text);
  if (/(.)\1{5,}/u.test(text)) return SPAM;
  const counts = new Map();
  for (const c of chars) counts.set(c, (counts.get(c) || 0) + 1);
  if (chars.length >= 8 && Math.max(...counts.values()) / chars.length > 0.6) return SPAM;
  if (!/[\p{L}\p{N}]/u.test(text)) return "写点文字吧";
  return null;
}

export function screen(kind, raw, env) {
  const text = squish(raw);
  const [min, max] = LIMITS[kind];
  const n = size(text);
  if (n < min) return { verdict: "reject", error: kind === "nick" ? `昵称至少 ${min} 个字` : `至少写 ${min} 个字` };
  if (n > max) return { verdict: "reject", error: kind === "nick" ? `昵称最多 ${max} 个字` : `最多 ${max} 个字，精简一下` };
  const probe = text.normalize("NFKC");
  const junk = junkMessage(probe);
  if (junk) return { verdict: "reject", error: junk };
  const lower = probe.toLowerCase();
  const bad = badWords(env).find((w) => lower.includes(w.toLowerCase()));
  if (bad) return kind === "nick" ? { verdict: "reject", error: "这个昵称不能用" } : { verdict: "hold", text, reason: "命中词：" + bad };
  const hit = CONTACT.find((re) => re.test(probe));
  if (hit) return kind === "nick" ? { verdict: "reject", error: "昵称里不要放网址或联系方式" } : { verdict: "hold", text, reason: "疑似广告或留联系方式" };
  return { verdict: "ok", text };
}

export const bookIdOk = (s) => typeof s === "string" && Object.hasOwn(BOOKS, s);
export const targetOk = (s) => typeof s === "string" && /^[nc]:[0-9a-f-]{36}$/.test(s);
