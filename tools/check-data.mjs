// 检查书单和颐养、节气的数据格式，加书、加文章、改节气文案之后跑一遍：node tools/check-data.mjs
// 有一项不对就退出码为 1，并说清楚是哪本书、哪个字段。只读，不改任何文件。
// 检查的是：书单 assets/shufang.json、颐养 assets/yiyang-data.js、节气日历 jieqi.ics，
// 以及它们和首页 index.html、日历脚本 tools/make-ics.py 里“应该一样”的那几份节气表是否一致。

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => readFileSync(join(root, f), "utf8");
let failed = 0;
const bad = (msg) => { console.log(`失败  ${msg}`); failed++; };
const check = (name, problems) => {
  if (problems.length) { console.log(`失败  ${name}`); problems.forEach((p) => console.log(`        ${p}`)); failed++; }
  else console.log(`通过  ${name}`);
};
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const HEX = /^#[0-9a-f]{3,8}$/i;

// ---------------------------------------------------------------------------
// 书单
// ---------------------------------------------------------------------------
{
  const data = JSON.parse(read("assets/shufang.json"));
  const books = data.shu;
  const p = [];
  if (!Array.isArray(books) || !books.length) p.push("shu 不是书的列表，或者是空的");
  const ids = new Set(), names = new Set();
  const today = new Date().toISOString().slice(0, 10);
  for (const b of books || []) {
    const at = `《${b.ming || "?"}》(${b.id || "没有 id"})`;
    for (const k of ["id", "ming", "zuozhe", "shidai", "lei", "jieshao"]) if (typeof b[k] !== "string" || !b[k].trim()) p.push(`${at} 缺 ${k}`);
    if (b.id && !/^[a-z0-9-]+$/.test(b.id)) p.push(`${at} 的 id 只能用小写字母、数字、短横线（它会出现在网址 # 后面）`);
    if (ids.has(b.id)) p.push(`${at} 的 id 重复了`); ids.add(b.id);
    if (names.has(b.ming)) p.push(`${at} 的书名重复了`); names.add(b.ming);
    if (!["xian", "jing", "ping"].includes(b.zhuang)) p.push(`${at} 的 zhuang 只能是 xian、jing、ping，现在是 ${b.zhuang}`);
    for (const k of ["se", "zi", "dian"]) if (b[k] !== undefined && !HEX.test(b[k])) p.push(`${at} 的 ${k} 不是颜色（要 #开头的十六进制），现在是 ${b[k]}`);
    if (b.zhuang !== "xian" && !b.se) p.push(`${at} 是${b.zhuang === "jing" ? "精装" : "平装"}，要有 se（书的底色）`);
    if (b.xing !== undefined && !["hu", "yuan"].includes(b.xing)) p.push(`${at} 的 xing 只能是 hu 或 yuan，现在是 ${b.xing}`);
    // 页面会把 h、d 夹到范围里，超出的不报错但会悄悄变样，所以这里直接要求在范围内
    for (const [k, lo, hi] of [["h", 140, 280], ["d", 6, 44], ["w", 60, 260]]) {
      if (b[k] !== undefined && !(Number.isFinite(b[k]) && b[k] >= lo && b[k] <= hi)) p.push(`${at} 的 ${k} 要在 ${lo}–${hi} 之间，现在是 ${b[k]}`);
    }
    if (b.zhai && !b.chu) p.push(`${at} 写了摘句 zhai，没写出处 chu`);
    if (b.chu && !b.zhai) p.push(`${at} 写了出处 chu，没写摘句 zhai`);
    if (b.tui !== undefined && typeof b.tui !== "boolean") p.push(`${at} 的 tui 只能是 true 或 false`);
    if (b.ri !== undefined && !isDate(b.ri)) p.push(`${at} 的 ri（上架日期）要写成 2026-10-29 这样的真实日期，现在是 ${b.ri}`);
    if (isDate(b.ri) && b.ri > today) p.push(`${at} 的上架日期 ${b.ri} 还没到`);
    if (b.du !== undefined && (!Array.isArray(b.du) || b.du.some((t) => typeof t !== "string" || !t.trim()))) p.push(`${at} 的 du 要是一组文字（每本两三句读后感）`);
    // 摊开的书里“微信读书的热门划线和想法”：src/shufang/ui/09-ping.js 读它。划线人数 n 可以没有；每条划线要有原句 t
    if (b.ping !== undefined) {
      const pg = b.ping, ok = (x) => typeof x === "string" && x.trim();
      if (typeof pg !== "object" || pg === null || Array.isArray(pg)) p.push(`${at} 的 ping 要是一个对象 { chu, hua }`);
      else {
        if (pg.chu !== undefined && !ok(pg.chu)) p.push(`${at} 的 ping.chu 要是文字`);
        if (!Array.isArray(pg.hua) || !pg.hua.length) p.push(`${at} 的 ping.hua 要是一组划线（至少一条）`);
        else pg.hua.forEach((h, i) => {
          if (!ok(h.t)) p.push(`${at} 的第 ${i + 1} 条划线缺原句 t`);
          if (h.n !== undefined && !(Number.isFinite(h.n) && h.n >= 0)) p.push(`${at} 的第 ${i + 1} 条划线的人数 n 要是数字`);
          for (const [j, c] of (h.xiang || []).entries()) if (!ok(c.t)) p.push(`${at} 的第 ${i + 1} 条划线的第 ${j + 1} 条想法缺文字 t`);
        });
        for (const k of Object.keys(pg)) if (!["chu", "hua"].includes(k)) p.push(`${at} 的 ping 里有没见过的字段 ${k}`);
      }
    }
    for (const k of ["hua", "zhai", "chu"]) if (b[k] !== undefined && typeof b[k] !== "string") p.push(`${at} 的 ${k} 要是文字`);
  }
  const known = new Set(["id", "ming", "zuozhe", "shidai", "lei", "jieshao", "zhuang", "se", "zi", "dian", "xing", "w", "h", "d", "zhai", "chu", "hua", "tui", "ri", "du", "ping"]);
  for (const b of books || []) for (const k of Object.keys(b)) if (!known.has(k)) p.push(`《${b.ming}》有没见过的字段 ${k}（拼错了？页面不会读它）`);
  check(`书单：${books?.length ?? 0} 本书的字段、颜色、范围、日期、id`, p);
}

// ---------------------------------------------------------------------------
// 颐养 + 节气表
// ---------------------------------------------------------------------------
const NAMES = ["立春", "雨水", "惊蛰", "春分", "清明", "谷雨", "立夏", "小满", "芒种", "夏至", "小暑", "大暑", "立秋", "处暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒"];
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read("assets/yiyang-data.js"), ctx);
const Y = ctx.window.YIYANG;
{
  const p = [];
  if (Y.JQ.length !== 24) p.push(`JQ 要有 24 个节气，现在是 ${Y.JQ.length} 个`);
  Y.JQ.forEach((r, i) => {
    if (r[0] !== NAMES[i]) p.push(`JQ 第 ${i + 1} 个应该是${NAMES[i]}（从立春数起），现在是${r[0]}`);
    if (r.length !== 5 || r.some((x) => typeof x !== "string" || !x.trim())) p.push(`${r[0]} 要有 5 项文字：节气、抽屉、原文、出处、题目`);
    if (!(r[1] in Y.CENG)) p.push(`${r[0]} 的抽屉“${r[1]}”不在 CENG 里（${Object.keys(Y.CENG).join("、")}）`);
  });
  for (const k of Object.keys(Y.WEN)) {
    const w = Y.WEN[k], at = `文章“${k}”`;
    if (!NAMES.includes(k)) p.push(`${at}：键要是节气名`);
    for (const f of ["ju", "chu", "baihua", "xiaoshi"]) if (typeof w[f] !== "string" || !w[f].trim()) p.push(`${at} 缺 ${f}`);
    if (!Array.isArray(w.daoli) || !w.daoli.length || w.daoli.some((x) => typeof x !== "string" || !x.trim())) p.push(`${at} 的 daoli 要是至少一段文字`);
    if (typeof w.chu === "string" && !/^《.+》$/.test(w.chu)) p.push(`${at} 的出处要写成《书名·篇名》`);
    // 写进页面的原文要和节气表里那一句对得上，不然卡片和文章讲的不是同一句
    const row = Y.JQ.find((r) => r[0] === k);
    if (row && w.ju && !w.ju.includes(row[2].replace(/……/g, "")) && !row[2].split(/，|……/).some((x) => x && w.ju.includes(x))) p.push(`${at} 的原文和节气表里的“${row[2]}”对不上`);
  }
  check(`颐养：24 节气表、${Object.keys(Y.WEN).length} 篇文章的格子`, p);
}

// 同一份节气表在三个地方各抄了一份（首页、颐养、日历脚本），要一致
{
  const p = [];
  const block = (s, start) => { const i = s.indexOf(start); return i < 0 ? "" : s.slice(i, s.indexOf("];", i)); };
  const home = [...block(read("index.html"), "const JIEQI = [").matchAll(/\["([^"]+)",\s*"([^"]+)",\s*"([^"]*)",\s*"(\w+)"\]/g)].map((m) => ({ name: m[1], ting: m[2] }));
  const ics = [...block(read("tools/make-ics.py"), "JIEQI = [").matchAll(/\("([^"]+)",\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)"\)/g)].map((m) => ({ name: m[1], ting: m[2], ceng: m[3], title: m[4] }));
  if (home.length !== 24) p.push(`首页 index.html 里的 JIEQI 要有 24 个，读到 ${home.length} 个`);
  if (ics.length !== 24) p.push(`tools/make-ics.py 里的 JIEQI 要有 24 个，读到 ${ics.length} 个`);
  NAMES.forEach((n, i) => {
    const y = Y.JQ[i], h = home.find((x) => x.name === n), c = ics.find((x) => x.name === n);
    if (!h || !c) { p.push(`${n}：首页或日历脚本里找不到`); return; }
    if (h.ting !== c.ting) p.push(`${n}：首页写“${h.ting}”，日历脚本写“${c.ting}”`);
    if (c.title !== y[4]) p.push(`${n}：日历脚本的颐养题目“${c.title}”和颐养页的“${y[4]}”不一样（改了题目要跑 python tools/make-ics.py）`);
    if (c.ceng !== `${Y.CENG[y[1]]} · ${y[1]}`) p.push(`${n}：日历脚本的“${c.ceng}”和颐养页的“${Y.CENG[y[1]]} · ${y[1]}”不一样`);
  });
  check("三份节气表（首页、颐养、日历脚本）互相一致", p);

  // 日历文件本身：每个节气 6 年各一条，标题和说明里的字对得上
  const text = read("jieqi.ics").replace(/\r?\n[ \t]/g, ""); // ICS 长行会折行，先接回去
  const events = text.split("BEGIN:VEVENT").slice(1).map((e) => ({
    uid: /UID:(.+)/.exec(e)?.[1]?.trim(), summary: /SUMMARY:(.+)/.exec(e)?.[1]?.trim(), desc: /DESCRIPTION:(.+)/.exec(e)?.[1] || "", start: /DTSTART;VALUE=DATE:(\d{8})/.exec(e)?.[1],
  }));
  const q = [];
  if (events.length !== 144) q.push(`jieqi.ics 应该有 144 条（24 个节气 × 6 年），现在是 ${events.length} 条`);
  const uids = new Set();
  for (const e of events) {
    if (uids.has(e.uid)) q.push(`UID 重复：${e.uid}`); uids.add(e.uid);
    const name = e.summary?.split(" · ")[0], c = ics.find((x) => x.name === name);
    if (!c) { q.push(`日历里有不认识的节气：${e.summary}`); continue; }
    if (e.summary !== `${c.name} · ${c.ting}`) q.push(`${e.start} ${name}：标题“${e.summary}”和日历脚本不一样`);
    if (!e.desc.includes(`《${c.title}》`)) q.push(`${e.start} ${name}：说明里没有题目《${c.title}》`);
  }
  for (const n of NAMES) { const k = events.filter((e) => e.summary?.startsWith(n + " ·")).length; if (k !== 6) q.push(`${n} 应该有 6 条，现在是 ${k} 条`); }
  // 日历里每个节气的日期，要和全站共用的节气数据一致
  const D = (() => { const c = { window: {} }; vm.createContext(c); vm.runInContext(read("assets/jieqi-data.js"), c); return c.window.JIEQI_DATA; })();
  for (const e of events) {
    const m = /^jieqi-(\d{4})-(\d{2})@/.exec(e.uid || "");
    if (m && D.ri[m[1]] && e.start !== `${m[1]}${D.ri[m[1]][+m[2]]}`) q.push(`${e.uid}：日历写 ${e.start}，节气数据是 ${m[1]}${D.ri[m[1]][+m[2]]}（改了数据要跑 python tools/make-ics.py）`);
  }
  check("节气日历 jieqi.ics：条数、UID、标题和颐养题目", q);
}

// ---------------------------------------------------------------------------
// 节气数据 assets/jieqi-data.js：本身合不合理；八字站就在旁边时，再和精确引擎逐个对一遍
// ---------------------------------------------------------------------------
{
  const c = { window: {} }; vm.createContext(c);
  vm.runInContext(read("assets/jieqi-data.js"), c); vm.runInContext(read("assets/jieqi.js"), c);
  const D = c.window.JIEQI_DATA, J = c.window.Jieqi, p = [];
  for (let y = D.from; y <= D.to; y++) {
    const r = D.ri[y];
    if (!r || r.length !== 24) { p.push(`${y} 年要有 24 个节气`); continue; }
    r.forEach((md, i) => {
      const m = +md.slice(0, 2), d = +md.slice(2);
      if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31) || new Date(y, m - 1, d).getDate() !== d) p.push(`${y} 年第 ${i} 个节气日期不对：${md}`);
      if (i > 0 && md <= r[i - 1]) p.push(`${y} 年第 ${i} 个节气没有排在前一个后面`);
    });
    if (p.length > 8) break;
  }
  const thisYear = new Date().getFullYear();
  if (thisYear + 2 > D.to) p.push(`节气数据只到 ${D.to} 年，快用完了：node tools/make-jieqi.mjs 改大 TO`);
  // 读取脚本：随便抽几天，当前节气不晚于今天、下一个晚于今天；干支六十天一圈
  for (const dt of [new Date(2026, 0, 3), new Date(2026, 1, 18), new Date(2026, 10, 4), new Date(2030, 11, 31)]) {
    const [i, d] = J.dang(dt), [, n] = J.xia(dt);
    if (!(d <= dt && n > dt)) p.push(`${dt.toDateString()}：Jieqi.dang / xia 的结果不对`);
  }
  if (J.ganzhi(new Date(2024, 0, 61)) !== J.ganzhi(new Date(2024, 0, 1))) p.push("干支应该六十天一圈");
  // 颐养的“当令”（从立春数起）要和节气数据（从小寒数起）逐天对得上：2026–2031 年每一天都查一遍，边界日（换节气那天、年初年末）也在里面
  vm.runInContext(read("assets/yiyang-data.js"), c);
  const YY = c.window.YIYANG, bad = [];
  const terms = [];
  for (let y = 2025; y <= 2032; y++) D.ri[y].forEach((md, i) => terms.push([i, new Date(y, +md.slice(0, 2) - 1, +md.slice(2))]));
  for (let t = new Date(2026, 0, 1); t < new Date(2032, 0, 1); t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) {
    let i = 0; for (const [k, d] of terms) if (d <= t) i = k;     // 另写一遍最朴素的查法
    const want = (i + 22) % 24;
    if (YY.dang(t).xian !== want) { bad.push(`${t.toDateString()}：当令应该是第 ${want} 个（从立春数），页面算出 ${YY.dang(t).xian}`); if (bad.length > 5) break; }
  }
  p.push(...bad);
  check(`节气数据 ${D.from}–${D.to}：格式、顺序、读取脚本`, p);

  // 对账：八字站的精确引擎就在旁边时，每一年每一个节气、每一天的干支都对一遍
  try {
    const eng = await import(new URL("../../bazi-report/engine/bazi-core.js", import.meta.url).href);
    const LON = [285, 300, 315, 330, 345, 0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
    const q = [];
    for (let y = D.from; y <= D.to; y++) LON.forEach((lon, i) => {
      const t = eng.usToBeijing(eng.solarTermUs(y, lon)), md = String(t.month).padStart(2, "0") + String(t.day).padStart(2, "0");
      if (D.ri[y][i] !== md) q.push(`${y} 年第 ${i} 个节气：数据 ${D.ri[y][i]}，引擎 ${md}`);
    });
    let days = 0;
    for (let y = 2024; y <= 2060; y++) for (let m = 1; m <= 12; m++) for (const d of [1, 8, 15, 22, 28]) {
      days++;
      if (J.ganzhi(new Date(y, m - 1, d)) !== eng.dayGz(y, m, d)) q.push(`${y}-${m}-${d} 的干支：数据 ${J.ganzhi(new Date(y, m - 1, d))}，引擎 ${eng.dayGz(y, m, d)}`);
    }
    check(`和八字站精确引擎对账：${(D.to - D.from + 1) * 24} 个节气日期、${days} 天干支`, q.slice(0, 10));
  } catch (e) {
    console.log(`跳过  和八字站精确引擎对账（找不到旁边的 bazi-report 文件夹：${e.code || e.message}）`);
  }
}

console.log(failed ? `\n${failed} 项没通过` : "\n全部通过");
process.exit(failed ? 1 : 0);
