// 接口的回复和读请求，所有 functions/api/* 都用这一份。
// 回复一律是 JSON、不缓存，出错时带固定代码（server/error-codes.js）；空回复（204 这类）不带内容。
import { withCode } from "./error-codes.js";
import { originOk } from "./origin.js";

const JSON_HEAD = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

export const reply = (status, body, headers) => body === undefined || body === null
  ? new Response(null, { status, headers: { "cache-control": "no-store", ...headers } })
  : new Response(JSON.stringify(withCode(status, body)), { status, headers: { ...JSON_HEAD, ...headers } });

// 读 JSON 请求：只收 JSON、限长度、要是对象。origin 为真时还要求来自本站页面。
// 返回 { body } 或 { err }，err 是现成的回复
export async function readJson(request, { max = 4096, origin = false } = {}) {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return { err: reply(415, { error: "只收 JSON" }) };
  if (origin && !originOk(request)) return { err: reply(403, { error: "来源不对" }) };
  if (Number(request.headers.get("content-length") || 0) > max) return { err: reply(413, { error: "内容太长" }) };
  const text = await request.text();
  if (text.length > max) return { err: reply(413, { error: "内容太长" }) };
  let body;
  try { body = JSON.parse(text); } catch { return { err: reply(400, { error: "格式不对" }) }; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { err: reply(400, { error: "格式不对" }) };
  return { body };
}

// 跨站接口（账号、书房）：主站页面靠这几个头调用。OPTIONS 预检直接回，其余回复都补上
export async function withCors(request, env, corsHeaders, handle) {
  const cors = corsHeaders(request, env);
  if (request.method === "OPTIONS") return reply(Object.keys(cors).length ? 204 : 403, null, cors);
  const res = await handle();
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}
