import { withCode } from "./error-codes.js";
import { notFromOtherSite } from "./origin.js";

const JSON_HEAD = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

export const reply = (status, body, headers) => body === undefined || body === null
  ? new Response(null, { status, headers: { "cache-control": "no-store", ...headers } })
  : new Response(JSON.stringify(withCode(status, body)), { status, headers: { ...JSON_HEAD, ...headers } });

export async function readJson(request, { max = 4096, sameSiteOnly = false } = {}) {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return { err: reply(415, { error: "只收 JSON" }) };
  if (sameSiteOnly && !notFromOtherSite(request)) return { err: reply(403, { error: "来源不对" }) };
  if (Number(request.headers.get("content-length") || 0) > max) return { err: reply(413, { error: "内容太长" }) };
  const text = await request.text();
  if (text.length > max) return { err: reply(413, { error: "内容太长" }) };
  let body;
  try { body = JSON.parse(text); } catch { return { err: reply(400, { error: "格式不对" }) }; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { err: reply(400, { error: "格式不对" }) };
  return { body };
}

export async function withCors(request, env, corsHeaders, handle) {
  const cors = corsHeaders(request, env);
  if (request.method === "OPTIONS") return reply(Object.keys(cors).length ? 204 : 403, null, cors);
  const res = await handle();
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}
