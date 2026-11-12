// POST /api/content/<模块名>：所有付费内容的统一入口（模块登记在 paid/registry.js）。
// 浏览器发来排好的命盘（四柱、性别、大运），这里检查权限、生成内容。不存命盘，也不存 IP。
// 权限只在 paid/entitlement.js 里判断：没开放、没登录、没解锁都返回 402，need 字段说明差哪一步；本机预览放行。

import { MODULES } from "../../../paid/registry.js";
import { entitled, loggedIn, chartKeyOf } from "../../../paid/entitlement.js";
import { repOfChart } from "../../../engine/pair.js";
import { GAN, ZHI } from "../../../engine/bazi-core.js";
import { clientIp, overLimit, freeScenePick } from "../../../paid/account.js";
import { paidSkus, trialOpen } from "../../../paid/sku-pay.js";
import { originOk } from "../../../server/origin.js";
import { withCode } from "../../../server/error-codes.js";

const MAX_BODY = 4096;
const reply = (status, body) => new Response(JSON.stringify(withCode(status, body)), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const isGz = (s) => typeof s === "string" && s.length === 2 && GAN.includes(s[0]) && ZHI.includes(s[1]);
const isPillar = (q) => q && typeof q === "object" && typeof q.gan === "string" && typeof q.zhi === "string" && isGz(q.gan + q.zhi);
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

// 真实起运日期是后来加的，旧版本页面不发，所以三项要么都没有、要么都对
const validStep = (d) => d && isGz(d.gz) && isInt(d.startAge, 0, 120)
  && (d.startYear === undefined || (isInt(d.startYear, 1900, 2300) && isInt(d.startMonth, 1, 12) && isInt(d.startDay, 1, 31)));

// 只认这几个字段，格式不对就拒绝；返回出错原因，没问题返回 null
export function checkChart(c) {
  if (!c || typeof c !== "object") return "格式不对";
  if (!["男", "女"].includes(c.sex)) return "性别不对";
  const p = c.pillars;
  if (!p || !["year", "month", "day"].every((k) => isPillar(p[k])) || !(p.hour === null || isPillar(p.hour))) return "四柱不对";
  if (!Array.isArray(c.dayun) || c.dayun.length > 12 || !c.dayun.every(validStep)) return "大运不对";
  if (!isInt(c.birthYear, 1900, 2100) || !isInt(c.currentYear, 1900, 2100) || !isGz(c.currentGz)) return "年份不对";
  return null;
}

export async function onRequestPost({ request, env, params }) {
  const mod = MODULES[params.module];
  if (!mod) return reply(404, { error: "没有这项内容" });
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return reply(415, { error: "只收 JSON" });
  if (!originOk(request)) return reply(403, { error: "来源不对" });
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, { error: "内容太长" });
  let c;
  try { c = JSON.parse(text); } catch { return reply(400, { error: "格式不对" }); }
  const bad = checkChart(c);
  if (bad) return reply(400, { error: bad });
  if (await overLimit(env, "content", clientIp(request), 120)) return reply(429, { error: "操作太频繁，过一会儿再试" });

  const chartKey = await chartKeyOf(c);
  // 不登录的付款：开通了才给对应正文；没开通时只给遮挡用的开头。登记了 cost 的模块，已买额度的人仍走下面的权限检查。
  if (mod.forSkus && env.PAID_PREVIEW !== "1") {
    const skus = await paidSkus(env, c.holder, chartKey);
    const rep = skus.length || c.peek === true ? repOfChart(c) : null;
    const built = rep ? mod.build(rep, c.sex, c) : null;
    if (built?.error) return reply(400, { error: built.error });
    if (skus.length) {
      const content = mod.forSkus(built, skus);
      content.size = mod.size(built);
      return reply(200, { module: params.module, title: mod.title, content });
    }
    if (c.peek === true) {
      const content = mod.peek(built);
      content.size = mod.size(built);
      return reply(200, { module: params.module, title: mod.title, content, peek: true });
    }
    if (!mod.cost) return reply(402, { error: "还没有开通这项内容", need: "sku", module: params.module, title: mod.title });
  }
  if (mod.trial && env.PAID_PREVIEW !== "1") {
    const t = await trialOpen(env, c.holder, clientIp(request));
    if (!t.ok) return reply(t.status, { error: t.error, need: t.need, module: params.module, title: mod.title });
  }
  // 免费模块（registry 里 free: true）不扣额度，只看有没有登录
  const ok = mod.open ? { ok: true } : mod.free ? await loggedIn({ env, request }) : await entitled({ env, module: params.module, chartKey, request, cost: mod.cost, points: mod.points, kind: mod.kind, spend: c.spend === true });
  if (!ok.ok) return reply(402, { error: ok.reason, need: ok.need, module: params.module, title: mod.title, cost: mod.cost, points: mod.points });

  const rep = repOfChart(c);
  const content = mod.build(rep, c.sex, c, { preview: env.PAID_PREVIEW === "1" });
  if (content && content.error) return reply(400, { error: content.error });
  if (mod.size) content.size = mod.size(content);
  // 免费的“选一种难事”：页面上的限制防不住脚本，服务器再查一次（先生成再查，乱填的难事不会占掉名额）
  if (mod.onePick && ok.user) {
    const no = await freeScenePick(env, ok.user.id, chartKey, c.scene);
    if (no) return reply(no.status, { error: no.error, need: no.need, module: params.module });
  }
  return reply(200, { module: params.module, title: mod.title, content });
}
