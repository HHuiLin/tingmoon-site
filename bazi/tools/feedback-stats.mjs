import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const sql = readFileSync(new URL("./feedback-stats.sql", import.meta.url), "utf8")
  .replace(/--.*$/gm, "").replace(/\s+/g, " ").trim();
if (sql.includes('"')) { console.error("feedback-stats.sql 里不能有双引号：整段查询要放进 --command \"…\""); process.exit(1); }
const r = spawnSync(`npx.cmd -y wrangler d1 execute bazi-feedback --remote --command "${sql}"`, {
  stdio: "inherit", shell: true, cwd: new URL("..", import.meta.url),
});
process.exit(r.status ?? 1);
