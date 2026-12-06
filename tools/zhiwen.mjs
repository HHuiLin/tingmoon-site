import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, rmSync, readdirSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const filesIn = (dist) => walk(dist).map((f) => relative(dist, f).replace(/\\/g, "/"));

export const hashedName = (rel, text) => {
  const ext = extname(rel);
  return `${rel.slice(0, -ext.length)}.${createHash("sha256").update(text).digest("hex").slice(0, 8)}${ext}`;
};

const refPattern = (rel) => new RegExp(`(["'\`(=]\\/?)${esc(rel)}(?:\\?v=\\d+)?(?=["'\`)\\s>])`, "g");

export function fingerprint(dist, { hash, rewriteIn }) {
  const files = filesIn(dist);
  const jsonFirst = files.filter(hash).sort((a, b) => (extname(a) === ".json" ? 0 : 1) - (extname(b) === ".json" ? 0 : 1));
  const renamed = new Map();
  const rewrite = (text) => {
    for (const [from, to] of renamed) text = text.replace(refPattern(from), (_, lead) => lead + to);
    return text;
  };
  for (const rel of jsonFirst) {
    const text = rewrite(readFileSync(join(dist, rel), "utf8"));
    const to = hashedName(rel, text);
    writeFileSync(join(dist, to), text);
    rmSync(join(dist, rel));
    renamed.set(rel, to);
  }
  for (const rel of files.filter((f) => rewriteIn(f) && !renamed.has(f))) {
    const old = readFileSync(join(dist, rel), "utf8"), out = rewrite(old);
    if (out !== old) writeFileSync(join(dist, rel), out);
  }
  return renamed;
}

export function danglingRefs(dist, { pattern, inFiles }) {
  const bad = [];
  for (const rel of filesIn(dist).filter(inFiles)) {
    for (const m of readFileSync(join(dist, rel), "utf8").matchAll(pattern)) {
      if (!existsSync(join(dist, m[1].replace(/^\//, "").replace(/\?.*$/, "")))) bad.push(`${rel} → ${m[1]}`);
    }
  }
  return bad;
}
