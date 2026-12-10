import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const node = (name, script, limitSecs = 30) => ({ name, cmd: process.execPath, args: [script], limitSecs });
const CHECKS = [
  node("build", "tools/build-main.mjs", 120),
  node("web", "tools/test-web.mjs"),
  node("data", "tools/check-data.mjs"),
  node("shared", "tools/check-shared.mjs"),
  node("cos-site", "tools/test-cos-site.mjs"),
  node("writing", "tools/check-writing.mjs"),
  node("comments", "tools/check-comments.mjs"),
  node("feature-map", "tools/check-feature-map.mjs"),
  { name: "pages", cmd: process.platform === "win32" ? "python" : "python3", args: ["tools/test-pages.py"], limitSecs: 60 },
  node("layout-shift", "tools/test-layout-shift.mjs", 290),
  node("bazi-move", "tools/test-bazi-move.mjs", 90),
];
const FAIL_TAIL_LINES = 40;
const want = process.argv.slice(2);
const todo = want.length ? CHECKS.filter((c) => want.includes(c.name)) : CHECKS;
if (want.length && todo.length !== want.length) {
  console.error(`没有这项检查：${want.filter((w) => !CHECKS.some((c) => c.name === w)).join("、")}。可选：${CHECKS.map((c) => c.name).join("、")}`);
  console.error("用法：node tools/run-tests.mjs [检查名…]，不写检查名就全跑；任何一项失败，退出码是 1");
  process.exit(2);
}

const run = ({ name, cmd, args, limitSecs: limit }) => new Promise((resolve) => {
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
  if (!r.ok) console.log(r.out.split("\n").slice(-FAIL_TAIL_LINES).join("\n"));
}
const bad = results.filter((r) => !r.ok);
console.log(bad.length ? `\n${bad.length} 项失败：${bad.map((r) => r.name).join("、")}` : `\n${results.length} 项检查全部通过`);
process.exit(bad.length ? 1 : 0);
