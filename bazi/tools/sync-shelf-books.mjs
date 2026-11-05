// 把主站书房的书单（tingmoon-site/assets/shufang.json）抄成服务器认得的书号和书名：server/shelf-books.js。
// 为什么要抄：接口只认书单里有的书（不然谁都能随便造书号灌数据），消息里也要显示《书名》。
// 书单加了新书、改了书名，就跑一次：node tools/sync-shelf-books.mjs，再部署八字站。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const src = process.argv[2] || fileURLToPath(new URL("../../tingmoon-site/assets/shufang.json", import.meta.url));
const shu = JSON.parse(readFileSync(src, "utf8")).shu;
const map = Object.fromEntries(shu.map((b) => [b.id, b.ming]));
if (!Object.keys(map).length || Object.keys(map).some((k) => !/^[a-z0-9-]{1,32}$/.test(k))) { console.error("书单里的书号格式不对"); process.exit(1); }
writeFileSync(root + "server/shelf-books.js", `// 由 tools/sync-shelf-books.mjs 生成，不要手改：书房书单里的 书号 → 书名\nexport const BOOKS = ${JSON.stringify(map, null, 2)};\n`);
console.log(`已写入 ${Object.keys(map).length} 本书`);
