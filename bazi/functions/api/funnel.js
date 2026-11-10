// POST /api/funnel：匿名漏斗计数。只收固定的几种步骤，按天累加。
// 不存用户、IP、命盘，也不设 cookie。限流用的摘要一两天后删除，和其他接口一样。
import { originOk } from "../../server/origin.js";
import { clientIp, overLimit } from "../../paid/account.js";

export const EVENTS = ["new", "back_7", "back_30", "back_old", "report", "price_open", "pay_step", "paid_click", "opened"];
const MAX_BODY = 128;
const DAILY_MAX = 100000; // 每步每天的上限，被人刷也只会把这一步顶满
const empty = (status) => new Response(null, { status });

export async function onRequestPost({ request, env }) {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return empty(415);
  if (!originOk(request)) return empty(403);
  const text = await request.text();
  if (text.length > MAX_BODY) return empty(413);
  let b;
  try { b = JSON.parse(text); } catch { return empty(400); }
  if (!b || !EVENTS.includes(b.e)) return empty(400);
  if (await overLimit(env, "funnel", clientIp(request), 120)) return empty(429);
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  await env.DB.prepare("INSERT INTO funnel_daily (day, event, n) VALUES (?1, ?2, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1 WHERE n < ?3").bind(day, b.e, DAILY_MAX).run();
  return empty(204);
}
