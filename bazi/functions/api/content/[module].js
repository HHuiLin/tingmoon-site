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

  if (mod.open) {
    if (mod.trial) {
      const t = await trial(env, c.holder, clientIp(request));
      if (!t.ok) return reply(t.status, { error: t.error, need: t.need, ...meta });
    }
    return send(mod.build(repOfChart(c), c.sex, c));
  }

  if (preview(env)) return send(mod.build(repOfChart(c), c.sex, c, { preview: true }));
  const skus = await skusFor(env, c.holder, await chartKeyOf(c));
  if (!skus.length && c.peek !== true) return reply(402, { error: "还没有开通这项内容", need: "sku", ...meta });
  const built = mod.build(repOfChart(c), c.sex, c);
  if (built?.error) return reply(400, { error: built.error });
  const content = skus.length ? mod.forSkus(built, skus) : mod.peek(built);
  content.size = mod.size(built);
  return reply(200, { ...meta, content, ...(skus.length ? {} : { peek: true }) });
}
