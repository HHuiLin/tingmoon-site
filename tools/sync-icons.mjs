import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const iconsDir = resolve(root, "web/shared/icons");
const outFile = resolve(root, "web/shared/ui/icons-data.js");

const files = readdirSync(iconsDir)
  .filter((f) => f.endsWith(".svg"))
  .sort();

const data = {};

for (const file of files) {
  const name = basename(file, ".svg");
  const svg = readFileSync(resolve(iconsDir, file), "utf8");
  const paths = [...svg.matchAll(/<path\b([^>]*)\/>/gu)];
  let primary = "";
  let secondary = "";

  for (const [, attrs] of paths) {
    const dMatch = attrs.match(/\bd="([^"]+)"/u);
    if (!dMatch) continue;
    const isSecondary = /fill-opacity="/u.test(attrs);
    if (isSecondary) {
      secondary = dMatch[1];
    } else {
      primary = dMatch[1];
    }
  }

  data[name] = secondary ? { p: primary, s: secondary } : { p: primary };
}

const out = `export const ICON_SECONDARY_OPACITY = 0.38;\n\nexport const ICONS = ${JSON.stringify(data, null, 2)};\n`;
writeFileSync(outFile, out, "utf8");
console.log(`Synced ${files.length} SVG icons (${Buffer.byteLength(out)} B) -> web/shared/ui/icons-data.js`);
