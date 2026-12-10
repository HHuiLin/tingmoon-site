import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND } from "../web/shared/lib/brand.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = resolve(root, "web/main/assets");
const tmpHtml = resolve(outDir, ".share-card.tmp.html");
const tmpPng = resolve(outDir, ".share-card.tmp.png");
const outJpg = resolve(outDir, "share.jpg");
const oldPagesJpg = resolve(root, "assets/share.jpg");

mkdirSync(outDir, { recursive: true });

const CX = 400;
const CY = 376;

function polar(r, deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: (CX + r * Math.cos(rad)).toFixed(2), y: (CY + r * Math.sin(rad)).toFixed(2) };
}

const ticks = Array.from({ length: 72 }, (_, i) => {
  const deg = i * 5;
  const isCardinal = i % 18 === 0;
  const isTerm = i % 3 === 0;
  const r1 = isCardinal ? 236 : isTerm ? 244 : 254;
  const r2 = isCardinal ? 268 : isTerm ? 264 : 261;
  const p1 = polar(r1, deg);
  const p2 = polar(r2, deg);
  const stroke = isCardinal ? "rgba(24,26,28,0.58)" : isTerm ? "rgba(24,26,28,0.34)" : "rgba(24,26,28,0.18)";
  const sw = isCardinal ? 1.8 : isTerm ? 1.2 : 0.85;
  return `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${stroke}" stroke-width="${sw}" />`;
}).join("");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 800px; height: 800px; overflow: hidden; background: #F6F4EF; }
  .card {
    position: relative;
    width: 800px;
    height: 800px;
    background:
      radial-gradient(56% 52% at 50% 47%, rgba(47, 93, 107, 0.16), transparent 72%),
      radial-gradient(36% 36% at 56% 40%, rgba(181, 61, 47, 0.09), transparent 70%),
      #F6F4EF;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: "Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif;
    color: #181A1C;
  }
  .frame {
    position: absolute;
    inset: 28px;
    border: 1px solid rgba(24, 26, 28, 0.11);
  }
  svg { position: absolute; inset: 0; width: 800px; height: 800px; }
  .center {
    position: relative;
    z-index: 2;
    text-align: center;
    margin-top: -24px;
  }
  .title {
    font-size: 72px;
    font-weight: 500;
    letter-spacing: 0.3em;
    margin-right: -0.3em;
    color: #181A1C;
    line-height: 1.15;
  }
  .domain {
    position: absolute;
    bottom: 62px;
    left: 0;
    right: 0;
    text-align: center;
    font-family: "PingFang SC", system-ui, sans-serif;
    font-size: 18px;
    letter-spacing: 0.24em;
    color: #61666C;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="frame"></div>
    <svg viewBox="0 0 800 800">
      <circle cx="${CX}" cy="${CY}" r="276" fill="none" stroke="rgba(24,26,28,0.16)" stroke-width="1.2" />
      <circle cx="${CX}" cy="${CY}" r="228" fill="none" stroke="rgba(24,26,28,0.10)" stroke-width="1" />
      <ellipse cx="${CX}" cy="${CY}" rx="192" ry="136" transform="rotate(-23.44 ${CX} ${CY})" fill="none" stroke="rgba(47,93,107,0.34)" stroke-width="1.1" stroke-dasharray="4 5" />
      <line x1="${CX}" y1="100" x2="${CX}" y2="652" stroke="rgba(24,26,28,0.08)" stroke-width="1" />
      <line x1="124" y1="${CY}" x2="676" y2="${CY}" stroke="rgba(24,26,28,0.08)" stroke-width="1" />
      ${ticks}
      <circle cx="${CX}" cy="${CY - 276}" r="6" fill="#B53D2F" />
      <circle cx="${CX}" cy="${CY}" r="146" fill="rgba(246,244,239,0.9)" stroke="rgba(24,26,28,0.14)" stroke-width="1.1" />
    </svg>
    <div class="center">
      <div class="title">${BRAND}</div>
    </div>
    <div class="domain">LINYII.XIN</div>
  </div>
</body>
</html>`;

writeFileSync(tmpHtml, html, "utf8");

const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
execFileSync(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--window-size=800,800",
  "--force-device-scale-factor=1",
  `--screenshot=${tmpPng}`,
  `file://${tmpHtml}`,
]);

execFileSync("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", "88", tmpPng, "--out", outJpg], {
  stdio: "ignore",
});

rmSync(tmpHtml, { force: true });
rmSync(tmpPng, { force: true });
copyFileSync(outJpg, oldPagesJpg);
console.log("Generated square share image:", outJpg, "and", oldPagesJpg);
