import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fingerprint, danglingRefs, hashedName } from "./zhiwen.mjs";

let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };

const dist = mkdtempSync(join(tmpdir(), "zhiwen-"));
mkdirSync(join(dist, "assets/vendor"), { recursive: true });
writeFileSync(join(dist, "assets/shu.json"), '{"a":1}');
writeFileSync(join(dist, "assets/jieqi.js"), "jieqi();");
writeFileSync(join(dist, "assets/jieqi-data.js"), "data();");
writeFileSync(join(dist, "assets/vendor/motion.js"), "motion();");
writeFileSync(join(dist, "assets/kao.js"), 'fetch("assets/shu.json");');
writeFileSync(join(dist, "assets/hezuo.json"), "{}");
writeFileSync(join(dist, "index.html"), [
  '<script src="assets/jieqi.js?v=3"></script>',
  '<script src="assets/jieqi-data.js"></script>',
  '<script src="/assets/vendor/motion.js" defer></script>',
  '<script src="assets/kao.js"></script>',
  '<script>fetch("assets/shu.json")</script>',
].join("\n"));

const renamed = fingerprint(dist, { hash: (f) => /\.(js|json)$/.test(f) && f !== "assets/hezuo.json", rewriteIn: (f) => f.endsWith(".html") });
const html = readFileSync(join(dist, "index.html"), "utf8");
const name = (f) => renamed.get(f);

ok("改名后文件名里带 8 位内容指纹", /^assets\/jieqi\.[0-9a-f]{8}\.js$/.test(name("assets/jieqi.js")));
ok("原名文件不留在 dist/ 里", !existsSync(join(dist, "assets/jieqi.js")));
ok("不该改名的照旧", existsSync(join(dist, "assets/hezuo.json")) && !renamed.has("assets/hezuo.json"));
ok("页面引用换成新名字，去掉手写的 ?v=", html.includes(`"${name("assets/jieqi.js")}"`) && !html.includes("?v="));
ok("名字是另一个名字的前缀时不会改错（jieqi 和 jieqi-data）", html.includes(`"${name("assets/jieqi-data.js")}"`));
ok("以 / 开头的引用也改", html.includes(`"/${name("assets/vendor/motion.js")}"`));
ok("脚本里引用的数据文件先改名，脚本内容跟着改", readFileSync(join(dist, name("assets/kao.js")), "utf8").includes(name("assets/shu.json")));
ok("内容一样，名字就一样", hashedName("a/b.js", "x") === hashedName("a/b.js", "x") && hashedName("a/b.js", "x") !== hashedName("a/b.js", "y"));
ok("引用都能找到文件", danglingRefs(dist, { pattern: /["'(=](\/?assets\/[^"'`)\s>]+\.(?:json|js|css))(?=["'`)\s>?])/g, inFiles: (f) => f.endsWith(".html") }).length === 0);
writeFileSync(join(dist, "index.html"), '<script src="assets/meiyou.js"></script>');
ok("引用了不存在的文件能查出来", danglingRefs(dist, { pattern: /["'(=](\/?assets\/[^"'`)\s>]+\.(?:json|js|css))(?=["'`)\s>?])/g, inFiles: (f) => f.endsWith(".html") }).length === 1);

rmSync(dist, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
