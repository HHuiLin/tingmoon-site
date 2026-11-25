// POST /api/content/<模块名>：所有付费内容的统一入口（模块登记在 paid/registry.js）。
// 浏览器发来排好的命盘（四柱、性别、大运），这里检查权限、生成内容。不存命盘，也不存 IP。
// 能不能看只在 paid/entitlement.js 判断：没开通返回 402、need: "sku"；本机预览放行。

import { MODULES } from "../../../paid/registry.js";
import { chartKeyOf, preview, skusFor, trial } from "../../../paid/entitlement.js";
import { repOfChart } from "../../../engine/pair.js";
import { clientIp, overLimit } from "../../../paid/account.js";
import { chartProblem } from "../../../server/chart-check.js";
import { reply, readJson } from "../../../server/http.js";

export async function onRequestPost({ request, env, params }) {
  const mod = MODULES[params.module];
  if (!mod) return reply(404, { error: "没有这项内容" });
  const { body: c, err } = await readJson(request, { sameSiteOnly: true });
  if (err) return err;
  const bad = chartProblem(c);
  if (bad) return reply(400, { error: bad });
  if (await overLimit(env, "content", clientIp(request), 120)) return reply(429, { error: "操作太频繁，过一会儿再试" });
  const meta = { module: params.module, title: mod.title };
  const send = (content, extra) => {
    if (content?.error) return reply(400, { error: content.error });
    if (mod.size) content.size = mod.size(content);
    return reply(200, { ...meta, content, ...extra });
  };

  // 免费模块：样章、日柱第一句；trial 的只在新设备前 7 天开放
  if (mod.open) {
    if (mod.trial) {
      const t = await trial(env, c.holder, clientIp(request));
      if (!t.ok) return reply(t.status, { error: t.error, need: t.need, ...meta });
    }
    return send(mod.build(repOfChart(c), c.sex, c));
  }

  // 按项目开通的模块：开通了给对应正文，没开通只给遮挡用的开头（peek）
  const skus = await skusFor(env, c.holder, await chartKeyOf(c));
  if (!skus) return send(mod.build(repOfChart(c), c.sex, c, { preview: true }));
  if (!skus.length && c.peek !== true) return reply(402, { error: "还没有开通这项内容", need: "sku", ...meta });
  const built = mod.build(repOfChart(c), c.sex, c);
  if (built?.error) return reply(400, { error: built.error });
  const content = skus.length ? mod.forSkus(built, skus) : mod.peek(built);
  content.size = mod.size(built);
  return reply(200, { ...meta, content, ...(skus.length ? {} : { peek: true }) });
}
