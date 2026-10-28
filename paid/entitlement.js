// 付费权限检查：所有付费模块都只走这一个口子。
// 现在还没接收款和登录，线上一律返回“没开放”；本机测试（dev-server 设了 PAID_PREVIEW=1）可以直接看。
//
// 以后接上收款时，只改这里：
// 1. 单次购买：客户为“这张命盘 + 这个模块”付一次钱，D1 里记一条订单（chartKey、module、订单号、时间）。
//    浏览器带订单凭证来，查到订单且 chartKey、module 都对得上才放行。按命盘绑定，避免买一次给所有朋友看。
// 2. 会员：客户登录后有一个会员到期时间，没过期就放行所有 member: true 的模块，不限命盘。
// 两种都不存生日原文，只存 chartKey（四柱和性别算出来的摘要）。
// 但四柱本身能大致对应到出生的那两个小时，摘要也能被挨个试出来，所以订单表要当敏感数据保管、不对外。

export async function entitled({ env, module, chartKey, request }) {
  if (env.PAID_PREVIEW === "1") return { ok: true, via: "preview" };
  return { ok: false, reason: "付费查看还没开放" };
}

// 一张命盘的摘要：同一张命盘永远得到同一串字符，用来把订单绑到命盘上
export async function chartKeyOf(chart) {
  const p = chart.pillars;
  const text = [chart.sex, ...["year", "month", "day", "hour"].map((k) => (p[k] ? p[k].gan + p[k].zhi : "--"))].join("|");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
