// 一键跑全部测试：node tools/run-tests.mjs（或在 tools/ 里 npm test）
// 只跑部分：node tools/run-tests.mjs luck pair（名字是 test- 后面那段）
// 账号测试里有 500 单的压力测试，要三四分钟，所以每项单独设时限；任何一项失败，整体退出码就是 1。
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// [名字, 时限（秒）]：快的放前面，坏了早点知道
const TESTS = [["ui-build", 30], ["content", 120], ["sku-pay", 60], ["redeem", 60], ["luck", 60], ["pair", 60], ["feedback", 60], ["member", 120], ["pair-invite", 120], ["shelf", 120],["security", 180], ["account", 600]];
const want = process.argv.slice(2);
const todo = want.length ? TESTS.filter(([n]) => want.includes(n)) : TESTS;
if (want.length && todo.length !== want.length) {
  console.error(`没有这个测试：${want.filter((w) => !TESTS.some(([n]) => n === w)).join("、")}。可选：${TESTS.map(([n]) => n).join("、")}`);
  process.exit(2);
}

const run = ([name, limit]) => new Promise((resolve) => {
  const t0 = Date.now();
  const p = spawn(process.execPath, [`tools/test-${name}.mjs`], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  const timer = setTimeout(() => { out += `\n超过 ${limit} 秒，已停止`; p.kill(); }, limit * 1000);
  p.on("close", (code) => {
    clearTimeout(timer);
    resolve({ name, ok: code === 0, secs: Math.round((Date.now() - t0) / 1000), out });
  });
});

const results = [];
for (const t of todo) {
  const r = await run(t);
  results.push(r);
  console.log(`${r.ok ? "通过" : "失败"}  ${r.name}（${r.secs} 秒）`);
  if (!r.ok) console.log(r.out.split("\n").slice(-30).join("\n")); // 失败时才把最后一段输出给出来
}
const bad = results.filter((r) => !r.ok);
console.log(bad.length ? `\n${bad.length} 项失败：${bad.map((r) => r.name).join("、")}` : `\n${results.length} 项测试全部通过`);
process.exit(bad.length ? 1 : 0);
