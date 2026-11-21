// 一键跑全部测试：node tools/run-tests.mjs（或在 tools/ 里 npm test）
// 只跑部分：node tools/run-tests.mjs luck pair（名字是 test- 后面那段）
// 每个文件用自己的内存数据库，互不相干，所以同时跑；结果按下面的顺序打印。任何一项失败，整体退出码就是 1。
//
// 顺序上有两步要先做完，再同时跑其余的：
// 1. ui-build：检查 try.html 是不是 src/ 拼出来的最新版。要在生成 dist/ 之前查，不然生成时会把它重新拼好，查不出来
// 2. 生成 dist/（security 要检查打包内容）。生成会重写 try.html，不能和读 try.html 的测试同时做
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// [名字, 时限（秒）]。单个文件现在都在 15 秒内，时限留足余量，只为卡死时能停下来
const TESTS = [["ui-build", 30], ["content", 60], ["sku-pay", 60], ["redeem", 60], ["luck", 60], ["pair", 60], ["feedback", 60], ["member", 60], ["pair-invite", 60], ["shelf", 60], ["security", 90], ["account", 90], ["page", 90]];
const want = process.argv.slice(2);
const todo = want.length ? TESTS.filter(([n]) => want.includes(n)) : TESTS;
if (want.length && todo.length !== want.length) {
  console.error(`没有这个测试：${want.filter((w) => !TESTS.some(([n]) => n === w)).join("、")}。可选：${TESTS.map(([n]) => n).join("、")}`);
  process.exit(2);
}

const run = (file, limit, env = {}) => new Promise((resolve) => {
  const t0 = Date.now();
  const p = spawn(process.execPath, [file], { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  const timer = setTimeout(() => { out += `\n超过 ${limit} 秒，已停止`; p.kill(); }, limit * 1000);
  p.on("close", (code) => {
    clearTimeout(timer);
    resolve({ ok: code === 0, secs: Math.round((Date.now() - t0) / 100) / 10, out });
  });
});
const report = (name, r) => {
  console.log(`${r.ok ? "通过" : "失败"}  ${name}（${r.secs} 秒）`);
  if (!r.ok) console.log(r.out.split("\n").slice(-30).join("\n")); // 失败时才把最后一段输出给出来
};

const t0 = Date.now();
const results = [];
const first = todo.find(([n]) => n === "ui-build");
if (first) { const r = await run("tools/test-ui-build.mjs", first[1]); report("ui-build", r); results.push({ name: "ui-build", ...r }); }

const rest = todo.filter(([n]) => n !== "ui-build");
let env = {};
if (rest.some(([n]) => n === "security")) {
  const b = await run("tools/build-site.mjs", 60);
  if (!b.ok) { report("生成 dist/", b); results.push({ name: "生成 dist/", ...b }); }
  else env = { TEST_DIST_READY: "1" };
}

// 同时跑，最多和 CPU 核数一样多；最慢的两个先开始
const SLOW = ["security", "account"];
const queue = [...rest].sort((a, b) => SLOW.indexOf(b[0]) - SLOW.indexOf(a[0]));
const done = new Map();
const workers = Array.from({ length: Math.max(1, Math.min(availableParallelism(), queue.length)) }, async () => {
  while (queue.length) {
    const [name, limit] = queue.shift();
    done.set(name, await run(`tools/test-${name}.mjs`, limit, env));
  }
});
await Promise.all(workers);
for (const [name] of rest) { const r = done.get(name); report(name, r); results.push({ name, ...r }); }

const bad = results.filter((r) => !r.ok);
const secs = Math.round((Date.now() - t0) / 100) / 10;
console.log(bad.length ? `\n${bad.length} 项失败：${bad.map((r) => r.name).join("、")}（共 ${secs} 秒）` : `\n${results.length} 项测试全部通过（共 ${secs} 秒）`);
process.exit(bad.length ? 1 : 0);
