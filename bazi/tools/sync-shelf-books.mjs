import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const src = process.argv[2] || fileURLToPath(new URL("../../assets/shufang.json", import.meta.url));
const shu = JSON.parse(readFileSync(src, "utf8")).shu;
const map = Object.fromEntries(shu.map((b) => [b.id, b.ming]));
if (!Object.keys(map).length || Object.keys(map).some((k) => !/^[a-z0-9-]{1,32}$/.test(k))) { console.error("书单里的书号格式不对"); process.exit(1); }
writeFileSync(root + "server/shelf-books.js", `export const BOOKS = ${JSON.stringify(map, null, 2)};\n`);
console.log(`已写入 ${Object.keys(map).length} 本书`);
