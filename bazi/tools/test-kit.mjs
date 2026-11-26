import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RealDate = Date;
const HOUR = 3600000;
const rewindToFirstSecondOfHour = -(RealDate.now() % HOUR) + 1000;
class DateKeptInsideOneRateLimitHour extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + rewindToFirstSecondOfHour); }
  static now() { return RealDate.now() + rewindToFirstSecondOfHour; }
}
globalThis.Date = DateKeptInsideOneRateLimitHour;

export const root = fileURLToPath(new URL("..", import.meta.url));

export async function testDb() {
  const { Miniflare } = await import("miniflare");
  const mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
  const DB = await mf.getD1Database("DB");
  const stmts = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
    .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean);
  for (const s of stmts) await DB.prepare(s).run();
  return { mf, DB };
}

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

export const codes = [];
export const notices = [];
console.log = function captureLocalMailCodesAndNotices(...a) {
  const t = String(a[0]);
  const m = t.match(/本机验证码.*?(\d{6})$/);
  if (m) codes.push(m[1]);
  else if (t.startsWith("[本机通知]")) notices.push(t);
  else log(...a);
};
export const clearCodes = () => { codes.length = 0; };

export const CHART = { sex: "女", pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day: { gan: "戊", zhi: "戌" }, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 5 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" };
