// 各测试文件共用：固定时钟起点、内存数据库、通过/失败计数、示例命盘、截取本机验证码。
// 要放在测试文件 import 的第一行，这样时钟在产品代码运行前就调好了。

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// 限流按整点（按天的按 UTC 零点）分段计数。测试连续打到上限时如果正好跨过整点，计数清零，断言就会碰巧失败。
// 所以把时钟往回拨到当前整点的第 1 秒：日期和小时都不变，每个文件有 59 分钟余量。只往回拨，不跨天。
// Date.now() 和 new Date() 一起拨，免得两种取时间的写法对不上。传了参数的 new Date(x)、Date.parse、Date.UTC 不变。
const RealDate = Date;
const HOUR = 3600000;
const shift = -(RealDate.now() % HOUR) + 1000;
class TestDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); }
  static now() { return RealDate.now() + shift; }
}
globalThis.Date = TestDate;

export const root = fileURLToPath(new URL("..", import.meta.url));

// 内存 D1，跑完 migrations/ 里全部建表语句
export async function testDb() {
  const { Miniflare } = await import("miniflare");
  const mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
  const DB = await mf.getD1Database("DB");
  const stmts = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
    .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean);
  for (const s of stmts) await DB.prepare(s).run();
  return { mf, DB };
}

// 通过/失败计数。log 用原来的 console.log，不受下面截取验证码的影响
const log = console.log;
let failed = 0, total = 0;
export const ok = (name, cond, extra = "") => { total++; log(`${cond ? "通过" : "失败"}  ${name}${cond || !extra ? "" : " " + extra}`); if (!cond) failed++; };
export { log };
export const counts = () => ({ failed, total });
export async function done(mf) {
  if (mf) await mf.dispose();
  log(failed ? `\n共 ${total} 项，${failed} 项失败` : `\n共 ${total} 项，全部通过`);
  process.exit(failed ? 1 : 0);
}

// 本机发信（MAIL_DEV）会把验证码打到 console.log；截下来放进 codes，其余照常输出
export const codes = [];
export const notices = [];
console.log = (...a) => {
  const t = String(a[0]);
  const m = t.match(/本机验证码.*?(\d{6})$/);
  if (m) codes.push(m[1]);
  else if (t.startsWith("[本机通知]")) notices.push(t);
  else log(...a);
};
export const clearCodes = () => { codes.length = 0; };

export const CHART = { sex: "女", pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day: { gan: "戊", zhi: "戌" }, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 5 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" };
