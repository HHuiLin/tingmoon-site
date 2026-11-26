import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const TESTS_WITH_TIMEOUT_SECS = [["ui-build", 30], ["content", 60], ["sku-pay", 60], ["redeem", 60], ["luck", 60], ["pair", 60], ["feedback", 60], ["pair-invite", 60], ["shelf", 60], ["security", 90], ["account", 90], ["page", 90]];
const want = process.argv.slice(2);
const todo = want.length ? TESTS_WITH_TIMEOUT_SECS.filter(([n]) => want.includes(n)) : TESTS_WITH_TIMEOUT_SECS;
if (want.length && todo.length !== want.length) {
  console.error(`没有这个测试：${want.filter((w) => !TESTS_WITH_TIMEOUT_SECS.some(([n]) => n === w)).join("、")}。
用法：node tools/run-tests.mjs [名字…]   不写名字就全部跑，名字是 test- 后面那段
可选：${TESTS_WITH_TIMEOUT_SECS.map(([n]) => n).join("、")}`);
  process.exit(2);
}

const run = (file, timeoutSecs, env = {}) => new Promise((resolve) => {
  const t0 = Date.now();
  const p = spawn(process.execPath, [file], { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  const timer = setTimeout(() => { out += `\n超过 ${timeoutSecs} 秒，已停止`; p.kill(); }, timeoutSecs * 1000);
  p.on("close", (code) => {
    clearTimeout(timer);
    resolve({ ok: code === 0, secs: Math.round((Date.now() - t0) / 100) / 10, out });
  });
});
const report = (name, r) => {
  console.log(`${r.ok ? "通过" : "失败"}  ${name}（${r.secs} 秒）`);
  if (!r.ok) console.log(r.out.split("\n").slice(-30).join("\n"));
};

const t0 = Date.now();
const results = [];
const uiBuildBeforeDistRewritesTryHtml = todo.find(([n]) => n === "ui-build");
if (uiBuildBeforeDistRewritesTryHtml) { const r = await run("tools/test-ui-build.mjs", uiBuildBeforeDistRewritesTryHtml[1]); report("ui-build", r); results.push({ name: "ui-build", ...r }); }

const rest = todo.filter(([n]) => n !== "ui-build");
let env = {};
const securityChecksBuiltDist = rest.some(([n]) => n === "security");
if (securityChecksBuiltDist) {
  const b = await run("tools/build-site.mjs", 60);
  if (!b.ok) { report("生成 dist/", b); results.push({ name: "生成 dist/", ...b }); }
  else env = { TEST_DIST_READY: "1" };
}

const SLOWEST_START_FIRST = ["security", "account"];
const queue = [...rest].sort((a, b) => SLOWEST_START_FIRST.indexOf(b[0]) - SLOWEST_START_FIRST.indexOf(a[0]));
const done = new Map();
const workers = Array.from({ length: Math.max(1, Math.min(availableParallelism(), queue.length)) }, async () => {
  while (queue.length) {
    const [name, timeoutSecs] = queue.shift();
    done.set(name, await run(`tools/test-${name}.mjs`, timeoutSecs, env));
  }
});
await Promise.all(workers);
for (const [name] of rest) { const r = done.get(name); report(name, r); results.push({ name, ...r }); }

const bad = results.filter((r) => !r.ok);
const secs = Math.round((Date.now() - t0) / 100) / 10;
console.log(bad.length ? `\n${bad.length} 项失败：${bad.map((r) => r.name).join("、")}（共 ${secs} 秒）` : `\n${results.length} 项测试全部通过（共 ${secs} 秒）`);
process.exit(bad.length ? 1 : 0);
