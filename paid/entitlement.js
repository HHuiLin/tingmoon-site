// 付费权限检查：所有付费模块都只走这一个口子。
// 额度按“一张命盘 + 一个模块”扣一次，解锁以后这张命盘一直能看（换设备登录也行），避免买一次给所有朋友看。
// 有会员积分先用积分，不够再用对应的次数（八字用 users.credits，合盘用 extra_credits）。
// 只有页面明确说要解锁（spend: true，也就是客户点了按钮）才扣，单纯打开页面不会扣。
// 不存生日原文，只存 chartKey（四柱和性别算出来的摘要）。
// 但四柱本身能大致对应到出生的那两个小时，摘要也能被挨个试出来，所以 unlocks 表要当敏感数据保管、不对外。

import { accountOpen, currentUser, hasUnlock, spendCredit } from "./account.js";

export async function entitled({ env, module, chartKey, request, cost = 1, points = 0, kind = "bazi", spend = false }) {
  if (env.PAID_PREVIEW === "1") return { ok: true, via: "preview" };
  if (!accountOpen(env)) return { ok: false, need: "closed", reason: "付费查看还没开放" };
  const user = await currentUser(env, request);
  if (!user) return { ok: false, need: "login", reason: "先登录，才能看完整版" };
  if (await hasUnlock(env, user.id, chartKey, module)) return { ok: true, via: "unlock" };
  if (!spend) return { ok: false, need: "spend", reason: "这张命盘还没解锁" };
  if (await spendCredit(env, user.id, chartKey, module, cost, { points, kind })) return { ok: true, via: "spend" };
  return { ok: false, need: "credits", reason: "积分和额度都不够了，买一点再解锁" };
}

// 免费模块（比如选一种难事）：不扣额度，但开放登录后也要先登录
export async function loggedIn({ env, request }) {
  if (env.PAID_PREVIEW === "1" || !accountOpen(env)) return { ok: true };
  const user = await currentUser(env, request);
  return user ? { ok: true, user } : { ok: false, need: "login", reason: "先登录，才能看这一段" };
}

// 一张命盘的摘要：同一张命盘永远得到同一串字符，用来把订单绑到命盘上
export async function chartKeyOf(chart) {
  const p = chart.pillars;
  const text = [chart.sex, ...["year", "month", "day", "hour"].map((k) => (p[k] ? p[k].gan + p[k].zhi : "--"))].join("|");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
