import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const MODULES_IN_DEPENDENCY_ORDER = ["catalog", "terms", "tyme4ts", "bazi-core", "solar-time", "cities", "bazi", "shensha", "luck", "report", "themes", "pair"];
const START = "<!-- 引擎打包：开始（由 tools/inline-engine.mjs 生成，不要手改） -->";
const END = "<!-- 引擎打包：结束 -->";

function importsToModuleLookups(src, name) {
  const earlier = MODULES_IN_DEPENDENCY_ORDER.slice(0, MODULES_IN_DEPENDENCY_ORDER.indexOf(name));
  const out = src.replace(/^import\s*\{([^}]*)\}\s*from\s*"\.\/([\w-]+)\.js";?/gm, (_, list, dep) => {
    if (!earlier.includes(dep)) throw new Error(`${name} 引用了顺序靠后的 ${dep}`);
    return `const {${list.replace(/\s+as\s+/g, ": ")}} = M["${dep}"];`;
  });
  if (/^import\s/m.test(out)) throw new Error(`${name}.js 里有这个脚本不认识的 import 写法`);
  return out;
}

function removeExportListsInto(names, src) {
  return src.replace(/^export\s*\{([^}]*)\};?/gm, (_, list) => {
    for (const part of list.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [local, as] = part.split(/\s+as\s+/);
      names.push(as ? `${as}: ${local}` : local);
    }
    return "";
  });
}

function removeExportKeywordsInto(names, src) {
  return src.replace(/^export\s+(const|let|async function|function|class)\s+([\w$]+)/gm, (_, kind, id) => { names.push(id); return `${kind} ${id}`; });
}

function wrap(name) {
  const names = [];
  const src = removeExportKeywordsInto(names, removeExportListsInto(names, importsToModuleLookups(readFileSync(`${root}engine/${name}.js`, "utf8"), name)));
  if (/^export\s/m.test(src)) throw new Error(`${name}.js 里有这个脚本不认识的 export 写法`);
  return `M["${name}"] = (() => {\n${src}\nreturn { ${names.join(", ")} };\n})();`;
}

const bundle = `${START}
<script>
window.BaziEngine = (() => {
const M = {};
${MODULES_IN_DEPENDENCY_ORDER.map(wrap).join("\n")}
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
