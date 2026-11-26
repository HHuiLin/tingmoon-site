import { originSecretOk } from "../../server/origin.js";

export async function onRequest({ request, env, next }) {
  if (await originSecretOk(request, env)) return next();
  return new Response(JSON.stringify({ code: "direct_access", error: "请从 bazi.linyii.xin 访问" }), {
    status: 403, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
