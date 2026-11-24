// 把 engine/ 下的排盘引擎打包成一段普通脚本，写进 try.html 底部（两个标记之间）。
// 为什么：直接双击打开 try.html（file://）或在预览里看文件快照时，浏览器不允许页面去加载 engine/*.js，
// 页面会一直卡在“正在加载”。打包进去以后，不开本地服务器也能用。
// 页面用本地服务器打开时，仍然优先用 engine/ 里最新的文件，这段打包只是备用。
// 用法：改完 engine/ 里的任何文件后，运行  node tools/inline-engine.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// 按依赖顺序：被别人引用的排在前面
// 省市区表（regions.js，约 78 KB）不打包：页面第一次选出生地时才下载，地址带内容指纹（下面的 BaziRegionsAt）
const ORDER = ["catalog", "terms", "tyme4ts", "bazi-core", "solar-time", "cities", "bazi", "shensha", "luck", "report", "themes", "pair"];
const START = "<!-- 引擎打包：开始（由 tools/inline-engine.mjs 生成，不要手改） -->";
const END = "<!-- 引擎打包：结束 -->";

function wrap(name) {
  let src = readFileSync(`${root}engine/${name}.js`, "utf8");
  const names = [];
  // import { a, b } from "./x.js";  →  const { a, b } = M["x"];
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s*"\.\/([\w-]+)\.js";?/gm, (_, list, dep) => {
    if (!ORDER.slice(0, ORDER.indexOf(name)).includes(dep)) throw new Error(`${name} 引用了顺序靠后的 ${dep}`);
    return `const {${list.replace(/\s+as\s+/g, ": ")}} = M["${dep}"];`;
  });
  if (/^import\s/m.test(src)) throw new Error(`${name}.js 里有这个脚本不认识的 import 写法`);
  // export { a, b as c };
  src = src.replace(/^export\s*\{([^}]*)\};?/gm, (_, list) => {
    for (const part of list.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [local, as] = part.split(/\s+as\s+/);
      names.push(as ? `${as}: ${local}` : local);
    }
    return "";
  });
  // export const / let / function / async function / class
  src = src.replace(/^export\s+(const|let|async function|function|class)\s+([\w$]+)/gm, (_, kind, id) => { names.push(id); return `${kind} ${id}`; });
  if (/^export\s/m.test(src)) throw new Error(`${name}.js 里有这个脚本不认识的 export 写法`);
  return `M["${name}"] = (() => {\n${src}\nreturn { ${names.join(", ")} };\n})();`;
}

const bundle = `${START}
<script>
window.BaziEngine = (() => {
const M = {};
${ORDER.map(wrap).join("\n")}
return M;
})();
window.BaziRegionsAt = "engine/regions.js?v=${createHash("sha256").update(readFileSync(`${root}engine/regions.js`)).digest("hex").slice(0, 10)}";
</script>
${END}`;

const page = `${root}try.html`;
let html = readFileSync(page, "utf8");
const i = html.indexOf(START), j = html.indexOf(END);
if (i >= 0 && j > i) html = html.slice(0, i) + bundle + html.slice(j + END.length);
else html = html.replace("</body>", `${bundle}\n</body>`);
writeFileSync(page, html);
console.log(`已写入 try.html，引擎打包 ${(bundle.length / 1024).toFixed(0)} KB`);
