// 一键跑主站全部检查：node tools/run-tests.mjs
// 只跑部分：node tools/run-tests.mjs data pages（名字见下面的 CHECKS）
// 任何一项失败，整体退出码就是 1。失败时把那一项最后 40 行输出给出来。
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// [名字, 命令, 参数, 时限（秒）]
const CHECKS = [
  ["ui-build", process.execPath, ["tools/test-ui-build.mjs"], 30],
  ["data", process.execPath, ["tools/check-data.mjs"], 30],
  ["shared", process.execPath, ["tools/check-shared.mjs"], 30],
  ["writing", process.execPath, ["tools/check-writing.mjs"], 30],
  ["comments", process.execPath, ["tools/check-comments.mjs"], 30],
  ["pages", process.platform === "win32" ? "python" : "python3", ["tools/test-pages.py"], 60],
  ["slow-font", process.execPath, ["tools/test-slow-font.mjs"], 60],
];
const want = process.argv.slice(2);
const todo = want.length ? CHECKS.filter(([n]) => want.includes(n)) : CHECKS;
if (want.length && todo.length !== want.length) {
  console.error(`没有这项检查：${want.filter((w) => !CHECKS.some(([n]) => n === w)).join("、")}。可选：${CHECKS.map(([n]) => n).join("、")}`);
  process.exit(2);
}

const run = ([name, cmd, args, limit]) => new Promise((resolve) => {
  const t0 = Date.now();
  const p = spawn(cmd, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  p.on("error", (e) => { out += `\n没能启动：${e.message}`; });
  const timer = setTimeout(() => { out += `\n超过 ${limit} 秒，已停止`; p.kill(); }, limit * 1000);
  p.on("close", (code) => { clearTimeout(timer); resolve({ name, ok: code === 0, secs: Math.round((Date.now() - t0) / 1000), out }); });
});

const results = [];
for (const t of todo) {
  const r = await run(t);
  results.push(r);
  console.log(`${r.ok ? "通过" : "失败"}  ${r.name}（${r.secs} 秒）`);
  if (!r.ok) console.log(r.out.split("\n").slice(-40).join("\n"));
}
const bad = results.filter((r) => !r.ok);
console.log(bad.length ? `\n${bad.length} 项失败：${bad.map((r) => r.name).join("、")}` : `\n${results.length} 项检查全部通过`);
process.exit(bad.length ? 1 : 0);
