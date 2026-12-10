import { appendFileSync, copyFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const NEW_SITE_ORIGINS = ["https://linyii.xin", "https://www.linyii.xin"];
const MOVE_PAGE_CSP = `default-src 'none'; script-src 'unsafe-inline'; frame-ancestors ${NEW_SITE_ORIGINS.join(" ")}; base-uri 'none'`;

export function addMovePage(outDir) {
  if (!existsSync(join(outDir, "_headers"))) throw new Error(`${outDir} 里没有 _headers，先在旧代码上生成八字站的 dist/`);
  copyFileSync(join(root, "move.html"), join(outDir, "move.html"));
  const rule = (path) => `${path}
  ! Content-Security-Policy
  Content-Security-Policy: ${MOVE_PAGE_CSP}
  Cache-Control: no-store
  X-Robots-Tag: noindex
`;
  appendFileSync(join(outDir, "_headers"), rule("/move") + rule("/move.html"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (!target) {
    console.error("用法：node tools/add-move-page.mjs <旧八字站的 dist 目录>\n把搬家页 move.html 和它的响应头加进旧八字站的构建结果，再部署到 bazi-cece");
    process.exit(2);
  }
  addMovePage(resolve(target));
  console.log(`已把搬家页加进 ${target}`);
}
