// 查线上反馈统计（只读）：把 feedback-stats.sql 里的查询交给 wrangler d1 execute --command。
// 不用 --file：远程 --file 会当成导入，执行期间数据库暂停服务。
// 用法：node tools/feedback-stats.mjs（或双击 tools/看反馈.cmd）

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const sql = readFileSync(new URL("./feedback-stats.sql", import.meta.url), "utf8")
  .replace(/--.*$/gm, "").replace(/\s+/g, " ").trim();
// 语句里没有双引号，可以直接整段放进双引号
const r = spawnSync(`npx.cmd -y wrangler d1 execute bazi-feedback --remote --command "${sql}"`, {
  stdio: "inherit", shell: true, cwd: new URL("..", import.meta.url),
});
process.exit(r.status ?? 1);
