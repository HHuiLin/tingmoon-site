import { withCode } from "../../server/error-codes.js";
// POST /api/feedback：收下试算页每一节的“和你对得上吗”反馈，存进 D1（绑定名 DB）。
// 只收固定的几个选项，别的一律拒绝；不存出生信息、不存 IP。
// 部署在 Cloudflare Pages 上时自动生效（functions/ 目录就是 Pages Functions）。

// themes 是“四个生活主题”的免费版，表里允许它要先跑 migrations/0003；
// voices、comfort、combos、council、months 是后加的五节，要先跑 migrations/0004；pair（和一个人比一比）要先跑 0005
import { originOk } from "../../server/origin.js";
import { loggedIn } from "../../paid/entitlement.js";
import { clientIp, overLimit } from "../../paid/account.js";

export const PARTS = ["summary", "stages", "year", "themes", "voices", "comfort", "combos", "council", "months", "pair", "sample"];
export const ANSWERS = ["yes", "half", "no"];
export const REASONS = ["说得太笼统", "具体内容不对", "没看懂", "出生时间可能不准"];
const MAX_BODY = 1024;
// 每天最多收这么多条新反馈（改选不算）。挡不住有人刷，但能把刷进来的假数据和用掉的 D1 写入额度都限住。
// 按人限流要等绑定自己的域名后在 Cloudflare 规则里加，这里不存 IP
export const DAILY_MAX = 2000;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const reply = (status, error) => error
  ? new Response(JSON.stringify(withCode(status, { error })), { status, headers: { "content-type": "application/json; charset=utf-8" } })
  : new Response(null, { status });

// 返回出错原因；没问题返回 null
export function check(b) {
  if (!b || typeof b !== "object") return "格式不对";
  if (typeof b.id !== "string" || !ID_RE.test(b.id)) return "id 不对";
  if (!PARTS.includes(b.part)) return "part 不对";
  if (!ANSWERS.includes(b.answer)) return "answer 不对";
  if (!Array.isArray(b.reasons) || b.reasons.length > REASONS.length) return "reasons 不对";
  if (new Set(b.reasons).size !== b.reasons.length || !b.reasons.every((r) => REASONS.includes(r))) return "reasons 不对";
  // 选“对得上”不带原因；选另外两个至少带一个
  if ((b.answer === "yes") !== (b.reasons.length === 0)) return "reasons 和 answer 对不上";
  return null;
}

export async function onRequestPost({ request, env }) {
  // 原来这里拒收 *.pages.dev 来的请求（防刷规则只挂在 linyii.xin 上）。接 ESA（原来是 EdgeOne）后它是从 pages.dev 回源的，
  // 不能再拒；Cloudflare 上按人限流的规则也看不到真实用户了，防刷只剩下面的每日上限
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return reply(415, "只收 JSON");
  // 别的网站的页面不能往这里提交
  if (!originOk(request)) return reply(403, "来源不对");
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return reply(413, "内容太长");
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, "内容太长");
  let b;
  try { b = JSON.parse(text); } catch { return reply(400, "格式不对"); }
  const bad = check(b);
  if (bad) return reply(400, bad);
  // 反馈会影响以后怎么改内容，灌假数据等于投毒：开放登录后只收登录用户的，同一来源每小时也有上限。库里仍不记是谁
  if (!(await loggedIn({ env, request })).ok) return reply(401, "先登录");
  if (await overLimit(env, "feedback", clientIp(request), 60)) return reply(429, "操作太频繁，过一会儿再试");

  const now = new Date().toISOString();
  const { today, known } = await env.DB.prepare(
    "SELECT (SELECT COUNT(*) FROM feedback WHERE created_at >= ?1) AS today, EXISTS (SELECT 1 FROM feedback WHERE id = ?2) AS known",
  ).bind(now.slice(0, 10), b.id).first();
  if (!known && today >= (Number(env.DAILY_MAX) || DAILY_MAX)) return reply(429, "今天收到的反馈太多了，明天再试");

  // 同一个 id 改选时覆盖；id 和别的段落重复就不动它
  await env.DB.prepare(
    `INSERT INTO feedback (id, part, answer, reasons, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT (id) DO UPDATE SET answer = excluded.answer, reasons = excluded.reasons, updated_at = excluded.updated_at
     WHERE feedback.part = excluded.part`,
  ).bind(b.id, b.part, b.answer, JSON.stringify(b.reasons), now).run();
  return reply(204);
}
