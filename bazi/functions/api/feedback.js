import { clientIp, overLimit } from "../../paid/account.js";
import { reply as send, readJson } from "../../server/http.js";

export const PARTS = ["summary", "stages", "year", "themes", "voices", "comfort", "combos", "council", "months", "pair", "sample", "report"];
export const ANSWERS = ["yes", "half", "no"];
export const REASONS = ["说得太笼统", "具体内容不对", "没看懂", "出生时间可能不准"];
const MAX_BODY = 1024;
export const DAILY_MAX = 2000;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const reply = (status, error) => send(status, error ? { error } : null);

function feedbackProblem(b) {
  if (!b || typeof b !== "object") return "格式不对";
  if (typeof b.id !== "string" || !ID_RE.test(b.id)) return "id 不对";
  if (!PARTS.includes(b.part)) return "part 不对";
  if (!ANSWERS.includes(b.answer)) return "answer 不对";
  if (!Array.isArray(b.reasons) || b.reasons.length > REASONS.length) return "reasons 不对";
  if (new Set(b.reasons).size !== b.reasons.length || !b.reasons.every((r) => REASONS.includes(r))) return "reasons 不对";
  if ((b.answer === "yes") !== (b.reasons.length === 0)) return "reasons 和 answer 对不上";
  return null;
}

export async function onRequestPost({ request, env }) {
  const { body: b, err } = await readJson(request, { max: MAX_BODY, sameSiteOnly: true });
  if (err) return err;
  const bad = feedbackProblem(b);
  if (bad) return reply(400, bad);
  if (await overLimit(env, "feedback", clientIp(request), 60)) return reply(429, "操作太频繁，过一会儿再试");

  const now = new Date().toISOString();
  const { today, known } = await env.DB.prepare(
    "SELECT (SELECT COUNT(*) FROM feedback WHERE created_at >= ?1) AS today, EXISTS (SELECT 1 FROM feedback WHERE id = ?2) AS known",
  ).bind(now.slice(0, 10), b.id).first();
  if (!known && today >= (Number(env.DAILY_MAX) || DAILY_MAX)) return reply(429, "今天收到的反馈太多了，明天再试");

  await env.DB.prepare(
    `INSERT INTO feedback (id, part, answer, reasons, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT (id) DO UPDATE SET answer = excluded.answer, reasons = excluded.reasons, updated_at = excluded.updated_at
     WHERE feedback.part = excluded.part`,
  ).bind(b.id, b.part, b.answer, JSON.stringify(b.reasons), now).run();
  return reply(204);
}
