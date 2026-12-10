import { clientIp, overLimit } from "../../paid/account.js";
import { reply, readJson } from "../../server/http.js";

export const EVENTS = ["new", "back_7", "back_30", "back_old", "report", "price_open", "pay_step", "paid_click", "opened", "move_ok", "move_empty", "move_timeout"];
const MAX_BODY = 128;
const PER_EVENT_DAILY_MAX = 100000;
const empty = (status) => reply(status, null);

export async function onRequestPost({ request, env }) {
  const { body: b, err } = await readJson(request, { max: MAX_BODY, sameSiteOnly: true });
  if (err) return empty(err.status);
  if (!EVENTS.includes(b.e)) return empty(400);
  if (await overLimit(env, "funnel", clientIp(request), 120)) return empty(429);
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  await env.DB.prepare("INSERT INTO funnel_daily (day, event, n) VALUES (?1, ?2, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1 WHERE n < ?3").bind(day, b.e, PER_EVENT_DAILY_MAX).run();
  return empty(204);
}
