import { createHash } from "node:crypto";
import { rmSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fingerprint, danglingRefs } from "../../tools/zhiwen.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = join(root, "..");

let esbuild = null;
try { esbuild = await import("esbuild"); } catch {}
const minify = async (code, kind) => {
  if (!esbuild) return code;
  const opts = kind === "css"
    ? { loader: "css", minify: true }
    : { loader: "js", minify: true, target: "es2022", ...(kind === "module" ? { format: "esm" } : {}) };
  return (await esbuild.transform(code, opts)).code.trim();
};

const contentHash = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 10);

function copyLoginScriptBesideMainSite(siteDir) {
  const buf = readFileSync(join(repoRoot, "assets/zhanghao.js"));
  const name = `zhanghao.${contentHash(buf)}.js`;
  mkdirSync(join(siteDir, "assets"), { recursive: true });
  writeFileSync(join(siteDir, "assets", name), buf);
  return `/assets/${name}`;
}

const moveInScript = () => readFileSync(join(repoRoot, "web/shared/lib/bazi-move.js"), "utf8").replace(/^export /gm, "");

export const BAZI_HEADER_RULES = `# /bazi/engine/ 里的 bundle.<hash>.js 和 regions.js?v=<hash> 都带内容指纹，可以缓存一年
/bazi/engine/*
  Cache-Control: public, max-age=31536000, immutable
/bazi/share/*
  Cache-Control: public, max-age=86400
# /bazi/vendor/ 里的文件构建时按内容改名（tools/zhiwen.mjs），内容变了名字才变
/bazi/vendor/*
  Cache-Control: public, max-age=31536000, immutable
/bazi/legal.html
  X-Robots-Tag: noindex
`;

export const BAZI_REDIRECTS = "/bazi /bazi/ 301\n/bazi/try.html /bazi/ 301\n/bazi/try /bazi/ 301\n/bazi/ci.html /bazi/ci 301\n";

export async function buildBazi({ outDir = join(repoRoot, "dist", "bazi") } = {}) {
  const dist = resolve(outDir);
  const siteDir = join(dist, "..");
  (await import("./build-ui.mjs")).buildUi();
  await import("./inline-engine.mjs");

  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  mkdirSync(join(dist, "engine"));

  const ENG_START = "<!-- 引擎打包：开始（由 tools/inline-engine.mjs 生成，不要手改） -->";
  const ENG_END = "<!-- 引擎打包：结束 -->";
  let indexHtml = readFileSync(join(root, "try.html"), "utf8");
  const eStart = indexHtml.indexOf(ENG_START);
  const eEnd = indexHtml.indexOf(ENG_END);
  if (eStart < 0 || eEnd < eStart) throw new Error("try.html 里找不到引擎打包标记");
  const rawBlock = indexHtml.slice(eStart + ENG_START.length, eEnd);
  const scriptMatch = rawBlock.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
  if (!scriptMatch) throw new Error("try.html 的引擎打包块里找不到脚本");
  const bundleCode = await minify(scriptMatch[1], "js");
  const bundlePath = `engine/bundle.${contentHash(bundleCode)}.js`;
  writeFileSync(join(dist, bundlePath), bundleCode);

  indexHtml = (indexHtml.slice(0, eStart) + indexHtml.slice(eEnd + ENG_END.length).replace(/^\r?\n/, ""))
    .replace(
      /(<link rel="preload" href="vendor\/react-dom-[^"]+" as="script">)/,
      `$1\n<link rel="preload" href="${bundlePath}" as="script">`,
    )
    .replace(
      /<script type="module">/,
      `<script defer src="${bundlePath}"></script>\n<script type="module">`,
    );

  const { prerenderIntro } = await import("./prerender.mjs");
  const uiSource = indexHtml.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
  if (!uiSource) throw new Error("try.html 里找不到界面脚本");
  const introHtml = await prerenderIntro({ engineCode: scriptMatch[1], uiCode: uiSource, vendorDir: join(root, "vendor") });
  const ROOT_OPEN = '<div id="root">';
  const ROOT_CLOSE = "\n</div>\n<script>\n(function showSkeletonWhenNotFirstVisitIntro";
  const rootStart = indexHtml.indexOf(ROOT_OPEN);
  const rootEnd = indexHtml.indexOf(ROOT_CLOSE, rootStart);
  if (rootStart < 0 || rootEnd < 0) throw new Error("try.html 里找不到 #root 和后面的骨架脚本");
  const bootMarkup = indexHtml.slice(rootStart + ROOT_OPEN.length, rootEnd);
  indexHtml = indexHtml.slice(0, rootStart)
    + `<div id="root" data-yu="intro">${introHtml}</div>\n<template id="boot-ke">${bootMarkup}\n</template>`
    + indexHtml.slice(rootEnd + "\n</div>".length);

  const FIRST_VENDOR_SCRIPT = '<script defer src="vendor/react-';
  if (!indexHtml.includes(FIRST_VENDOR_SCRIPT)) throw new Error("try.html 里找不到 vendor 脚本，搬入脚本没有地方放");
  const moveIn = await minify(`(function startMovingOldBaziData() {\n${moveInScript()}\nwindow.baziMoveIn = moveBaziData(window);\n})();`, "js");
  indexHtml = indexHtml.replace(FIRST_VENDOR_SCRIPT, () => `<script>${moveIn}</script>\n${FIRST_VENDOR_SCRIPT}`);
  indexHtml = indexHtml.replace(/<script type="module">/, '<script type="module">\nawait window.baziMoveIn;');

  const LOGIN_SCRIPT_SRC = 'src="/assets/zhanghao.js"';
  if (!indexHtml.includes(LOGIN_SCRIPT_SRC)) throw new Error("try.html 里找不到登录组件 /assets/zhanghao.js");
  indexHtml = indexHtml.replace(LOGIN_SCRIPT_SRC, () => `src="${copyLoginScriptBesideMainSite(siteDir)}"`);

  if (esbuild) {
    for (const styleMatch of [...indexHtml.matchAll(/<style>([\s\S]*?)<\/style>/g)]) {
      const css = await minify(styleMatch[1], "css");
      indexHtml = indexHtml.replace(styleMatch[0], () => `<style>${css}</style>`);
    }
    const modMatch = indexHtml.match(/<script type="module">([\s\S]*?)<\/script>/);
    if (modMatch) {
      const js = (await minify(modMatch[1], "module")).replace(/<\/script/gi, "<\\/script");
      indexHtml = indexHtml.replace(modMatch[0], () => `<script type="module">${js}</script>`);
    }
  }
  writeFileSync(join(dist, "index.html"), indexHtml);

  const regionsCode = await minify(readFileSync(join(root, "engine/regions.js"), "utf8"), "module");
  writeFileSync(join(dist, "engine/regions.js"), regionsCode);

  copyFileSync(join(root, "legal.html"), join(dist, "legal.html"));
  copyFileSync(join(root, "ci.html"), join(dist, "ci.html"));
  mkdirSync(join(dist, "share"));
  for (const f of readdirSync(join(root, "share"))) {
    copyFileSync(join(root, "share", f), join(dist, "share", f));
  }
  mkdirSync(join(dist, "vendor"));
  for (const f of readdirSync(join(root, "vendor"))) {
    copyFileSync(join(root, "vendor", f), join(dist, "vendor", f));
  }

  fingerprint(dist, { hash: (f) => /^vendor\/[^/]+\.(js|css)$/.test(f), rewriteIn: (f) => f.endsWith(".html") });
  const dangling = danglingRefs(dist, { pattern: /["'(=](\/?(?:vendor|engine)\/[^"'`)\s>]+\.(?:json|js|css))(?=["'`)\s>?])/g, inFiles: (f) => f.endsWith(".html") });
  if (dangling.length) throw new Error("页面里引用了 dist/bazi/ 里没有的文件：\n  " + dangling.join("\n  "));

  console.log(`已生成 ${dist.slice(repoRoot.length)}（index.html ${(Buffer.byteLength(indexHtml) / 1024).toFixed(0)} KB，${bundlePath} ${(Buffer.byteLength(bundleCode) / 1024).toFixed(0)} KB${esbuild ? "，已压缩" : "，未安装 esbuild 跳过压缩"}）`);
  return { dist };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await buildBazi();
  } catch (e) {
    console.error(e.message || e);
    process.exit(1);
  }
}
