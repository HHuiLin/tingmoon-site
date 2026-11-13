// 审稿工具。素材只有一份，在 paid/content/*.json；Markdown 只是导出来给人读、改的。
//   node tools/content-md.mjs export life ~/Desktop/life.md     导出一层
//   node tools/content-md.mjs import life ~/Desktop/life.md     改过的条目写回，并取消审定，要重新审
//   node tools/content-md.mjs approve life                      整层标为审定
//   node tools/content-md.mjs approve month month.食神.比肩     只审定这些开头的条目
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LAYERS = ["rizhu", "yueling", "shishen", "life", "dayun", "zonglun", "month", "yearbook", "elder", "today"];
const OK_MARK = " · 已审定";

export function render(entries) {
  return entries.map((e) => {
    const lines = [`## ${e.id}${e.ok ? OK_MARK : ""}`, "", e.body];
    if (e.do) lines.push("", `可以做：${e.do.join("；")}`, `先别做：${e.skip.join("；")}`);
    return lines.join("\n");
  }).join("\n\n") + "\n";
}

export function parse(md) {
  return md.split(/\n(?=## )/).filter((s) => s.startsWith("## ")).map((sec) => {
    const head = sec.match(/^## (\S+)/)[1];
    let text = sec.replace(/^## .*\n/, "").trim();
    const out = { id: head };
    const m = text.match(/\n*可以做：(.*)\n先别做：(.*)$/);
    if (m) {
      out.do = m[1].split("；").map((x) => x.trim());
      out.skip = m[2].split("；").map((x) => x.trim());
      text = text.slice(0, m.index).trim();
    }
    out.body = text;
    return out;
  });
}

// 把改过的文字并回去。改过的条目不再算审定；id 对不上就报错，不写。
export function merge(entries, edited) {
  const by = new Map(entries.map((e) => [e.id, e]));
  const unknown = edited.filter((x) => !by.has(x.id)).map((x) => x.id);
  if (unknown.length) throw new Error(`素材里没有这些条目：${unknown.join("、")}`);
  const changed = [];
  const next = new Map(edited.map((x) => [x.id, x]));
  const list = entries.map((e) => {
    const x = next.get(e.id);
    if (!x) return e;
    const same = x.body === e.body && JSON.stringify(x.do) === JSON.stringify(e.do) && JSON.stringify(x.skip) === JSON.stringify(e.skip);
    if (same) return e;
    changed.push(e.id);
    return { ...e, body: x.body, ...(x.do ? { do: x.do, skip: x.skip } : {}), ok: false };
  });
  return { list, changed };
}

export const approve = (entries, prefixes = []) => entries.map((e) => (!prefixes.length || prefixes.some((p) => e.id.startsWith(p)) ? { ...e, ok: true } : e));

const fileOf = (layer) => fileURLToPath(new URL(`../paid/content/${layer}.json`, import.meta.url));
const load = (layer) => JSON.parse(readFileSync(fileOf(layer), "utf8"));
const save = (layer, list) => writeFileSync(fileOf(layer), `[\n${list.map((e) => "  " + JSON.stringify(e)).join(",\n")}\n]\n`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, layer, ...rest] = process.argv.slice(2);
  if (!["export", "import", "approve"].includes(cmd) || !LAYERS.includes(layer)) {
    console.error(`用法：node tools/content-md.mjs export|import|approve <${LAYERS.join("|")}> [文件或条目开头]`);
    process.exit(2);
  }
  const entries = load(layer);
  if (cmd === "export") {
    writeFileSync(rest[0], render(entries));
    console.log(`已导出 ${entries.length} 条，${entries.filter((e) => e.ok).length} 条已审定`);
  } else if (cmd === "import") {
    const { list, changed } = merge(entries, parse(readFileSync(rest[0], "utf8")));
    save(layer, list);
    console.log(changed.length ? `改了 ${changed.length} 条，这些条目需要重新审定：\n${changed.join("\n")}` : "没有改动");
  } else {
    const list = approve(entries, rest);
    save(layer, list);
    console.log(`已审定 ${list.filter((e) => e.ok).length} / ${list.length} 条`);
  }
}
