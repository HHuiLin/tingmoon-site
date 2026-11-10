// 所有 /api/* 的第一道门：只收经过 EdgeOne 转来的请求。
// EdgeOne 回源时用“设置”方式写入秘密头 X-Tm-Origin-Secret（值和 Cloudflare 的加密变量 ORIGIN_SECRET 相同），访客自己带的同名头会被覆盖。
// 直连 bazi-cece.pages.dev 的脚本没有这个秘密，到不了后面的限流和数据库，也就没法伪造 IP 绕过限流。
// 没设 ORIGIN_SECRET 时放行（本机、还没配好时）。配置顺序不能反：先配 EdgeOne，再设变量并部署，否则正式网址的接口也会被拒
import { originSecretOk } from "../../server/origin.js";

export async function onRequest({ request, env, next }) {
  if (await originSecretOk(request, env)) return next();
  return new Response(JSON.stringify({ code: "direct_access", error: "请从 bazi.tingmoon.com 访问" }), {
    status: 403, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
