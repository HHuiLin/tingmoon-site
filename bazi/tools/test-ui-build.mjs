import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildUi } from "./build-ui.mjs";
import { CATALOG } from "../engine/catalog.js";

const root = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };

for (const [dir, ext, what] of [["src/styles", ".css", "样式"], ["src/ui", ".js", "界面脚本"]]) {
  const files = readdirSync(join(root, dir)).filter((f) => f.endsWith(ext)).sort();
  ok(`${what}拆成了多个文件，文件名前面有序号`, files.length >= 2 && files.every((f) => /^\d\d-/.test(f)));
  ok(`每个${what}文件都不是空的，且以换行结尾`, files.every((f) => { const t = readFileSync(join(root, dir, f), "utf8"); return t.trim() !== "" && t.endsWith("\n"); }));
}
const EFFECT_FILES = ["02-hooks.js", "03-controls.js", "35-motion.js"];
const effectHits = readdirSync(join(root, "src/ui")).filter((f) => f.endsWith(".js") && !EFFECT_FILES.includes(f))
  .flatMap((f) => readFileSync(join(root, "src/ui", f), "utf8").split("\n").map((l, i) => (/\buse(Layout|Insertion)?Effect\b/.test(l) ? `  src/ui/${f}:${i + 1}  ${l.trim().slice(0, 90)}` : null)).filter(Boolean));
ok("业务代码不写 useEffect", !effectHits.length);
if (effectHits.length) console.log(`${effectHits.join("\n")}
  改法：useEffect 只放在 ${EFFECT_FILES.join("、")}。业务代码按用途选 02-hooks.js 里的函数：
    取数据 useAsync / useChartKey；订阅事件 useListen；订阅本页消息 useBus；登记回调 useSlot；
    参数变了要清状态 useResetWhen，或者给组件加 key；某个条件成立时做一次 useWhenTrue；打开时做一次 useMount；
    定时 useTimeout / useEvery；写进浏览器存储 usePersist；滚到某处 useScrollIntoView。
    这些都不合适，就在 02-hooks.js 写一个名字说清用途的新函数，不在业务文件里直接写。`);
ok("try.html 是最新的（src/ 拼出来和它一样；不是就运行 node tools/build-ui.mjs，不直接改 try.html）", !buildUi({ check: true }).changed);
const css = readdirSync(join(root, "src/styles")).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(root, "src/styles", f), "utf8")).join("\n");
ok("样式表里没有山水图地址（留在样式表里，打开页面就会下载）", !/shanshui(?:-card)?\.webp/.test(css));
const shan = readFileSync(join(root, "src/ui/10-account.js"), "utf8");
const summary = readFileSync(join(root, "src/ui/40-report.js"), "utf8");
const buy = readFileSync(join(root, "src/ui/15-buy.js"), "utf8");
ok("没排盘时的大图只挂在山水那一块上", /maskStyle\("shanshui\.webp", "center bottom"\)/.test(shan));
ok("结果页的小图只挂在总结笺上", /maskStyle\("shanshui-card\.webp", "right bottom"\)/.test(summary));
ok("定价弹窗的小图只挂在弹窗那一块上", /maskStyle\("shanshui-card\.webp", "right top"\)/.test(buy));
const app = readFileSync(join(root, "src/ui/90-app.js"), "utf8");
const form = readFileSync(join(root, "src/ui/30-form.js"), "utf8");
ok("这台设备已有命盘时，第一眼就用它，不先挂首页山水", /useState\(restoredChart\)/.test(app) && /function restoredChart\(/.test(form) && !/useShowMine/.test(form));
const pair = readFileSync(join(root, "src/ui/60-pair.js"), "utf8");
ok("合盘和近期关系的遮挡用自己的开头", /id === "pair"/.test(buy) && /id === "month"/.test(buy) && /publishPeek\("pair"/.test(pair) && /publishPeek\("month"/.test(pair) && /publishPeek\("chart"/.test(readFileSync(join(root, "src/ui/50-themes-paid.js"), "utf8")));
ok("换一对人时不先把开头清成假横线", !/publishPeek\("pair", null\)/.test(pair) && !/publishPeek\("month", null\)/.test(pair));
const ui = readdirSync(join(root, "src/ui")).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(root, "src/ui", f), "utf8")).join("\n");
ok("开通记录没变时不通知，不重复取正文", /if \(text === ownLast\) return;/.test(buy));
ok("弹窗有名字", /label="定价和付款"/.test(shan) && /<dialog [^>]*aria-label=\$\{label\}/.test(readFileSync(join(root, "src/ui/03-controls.js"), "utf8")));
ok("顶栏的站名是一级标题", /className="brand" role="heading" aria-level="1"/.test(app));
const controls = readFileSync(join(root, "src/ui/03-controls.js"), "utf8");
const dyStep = summary.slice(summary.indexOf("function DyStep("), summary.indexOf("function Stages("));
ok("大运每段的标题读得出年龄、干支和十神，能点开时也一样", /const label = `\$\{d\.ages/.test(summary) && /<\$\{Fold\} className="dy-fold"[^>]*label=\$\{label\}/.test(dyStep) && /<h3 aria-label=\$\{label\}>/.test(dyStep) && /aria-label=\$\{label\} aria-expanded/.test(controls));
const themesUi = readFileSync(join(root, "src/ui/50-themes-paid.js"), "utf8");
ok("每段大运在页面上只出现一次：付费内容放进时间线，不另列一组，大运流年页只放合冲关系", /<\$\{DyStep\}/.test(summary) && /<\$\{StageBody\} s=\$\{stage\}/.test(summary) && !/full-stages|stages\.map/.test(themesUi)
  && !/dy-paid|f=\$\{dyF\}/.test(readFileSync(join(root, "src/ui/80-luck.js"), "utf8")));
ok("长的节收起来：四主题、这个月的四块用手风琴，今年只摊开这个月", /<\$\{Accordion\} first=\$\{THEMES\[0\]\.key\}/.test(themesUi) && /看全年 \$\{m\.list\.length\} 个月/.test(themesUi) && /<\$\{MonthBody\} rep=\$\{rep\} s=\$\{s\} fold \/>/.test(summary));
ok("缓一缓排在十神后面、大运前面", /<\$\{Voices\}[^\n]*\n\s*<\$\{Comfort\}[^\n]*\n\s*<\$\{Stages\}/.test(app));
ok("缓一缓不放购买按钮，不写说明句，热线在这一节里", !/BuyRow|pay-open/.test(themesUi.slice(themesUi.indexOf("function Comfort("))) && !/马上能做的小事|喜用神说法不一/.test(themesUi) && /cf-help">[^<]*热线 <a href="tel:12356">/.test(themesUi));
ok("打印时收起来的段落全部展开", /\.fold-panel \{ height: auto !important/.test(css));
ok("等正文时不在页面文字里放占位的话", !/>正在写</.test(ui) && /function Wait\(\)/.test(ui) && /\.wait \{/.test(css));
ok("服务器不认本机的开通记录时，会重新核对", /resynced\.current = data; syncOwn\(\)/.test(ui));
ok("没开通时今天排在性格卡后面，开通了在前面", /paid\.owned\("today"\) && html`<\$\{Today\}[^`]*`\}\s*<\$\{Cover\}[^\n]*\n\s*\$\{!paid\.owned\("today"\) && html`<\$\{Today\}/.test(readFileSync(join(root, "src/ui/40-report.js"), "utf8") + app));
ok("性格卡标题下面接日柱第一句", /sum-title">\$\{t\.title\}<\/h2>\s*\$\{line !== "" && html`<p className="sum-day">/.test(summary));
ok("互相照顾、商量着来不会显示成对方", /r\.who === "both" \? 2/.test(pair));
ok("切换页面时标签栏宽度不变", !/pair-bar/.test(app) && !/pair-bar|\.page-tabs \{ max-width/.test(css));
ok("宽屏也是单栏，出生信息不在左边", !/grid-template-columns: 22rem/.test(css));
ok("排过盘后，出生信息只在八字测算页", /const showSide = intro \|\| page === "main"/.test(app) && /\$\{showSide && html`<aside/.test(app) && !/chart-first|pair-only|sample-first/.test(app + css));
ok("手机和电脑的区块顺序相同，样式里不调换大块位置", !/\\.(layout|page|report|side)[^{}]*\\{[^{}]*\\border:\\s*\\d/.test(css));
ok("关系只在合盘首页选，结果页不能换", (pair.match(/<\$\{PairRelation\}/g) || []).length === 1 && !/onRelation/.test(pair) && /onLock=\$\{saveRel\}/.test(pair));
ok("当面填的合盘进我的合盘，记下当时的命盘", /function useRememberTa/.test(pair) && /useRememberTa\(ta, relation, data\)/.test(pair) && /openTa=\$\{openTa\}/.test(pair));
ok("退出时清掉当面填的合盘记录", /filter\(\(x\) => !x\.ta\)/.test(readFileSync(join(root, "src/ui/10-account.js"), "utf8")));
const terms = readFileSync(join(root, "src/ui/20-terms.js"), "utf8");
const life = readFileSync(join(root, "src/ui/45-life-book.js"), "utf8");
const rule = (sel) => (css.match(new RegExp("^" + sel.replace(/[.]/g, "\\.") + " \\{[^}]*\\}", "m")) || [""])[0];
ok("折叠行和术语虚线不用朱色", rule(".acc .fold-head") && !/copper/.test(rule(".acc .fold-head")) && rule(".fold-head > .fold-chev") && !/copper/.test(rule(".fold-head > .fold-chev")) && !/dashed var\(--copper\)/.test(rule(".term")));
ok("折叠行整行能点，高度够手指点", /width: 100%/.test(rule(".fold-head")) && /min-height: 44px/.test(rule(".acc .fold-head")));
ok("折叠按钮和内容用 aria-controls 连起来", /aria-controls=\$\{id \+ "p"\}/.test(controls) && /role="region" aria-labelledby=\$\{id \+ "h"\}/.test(controls));
ok("折叠只有 Fold 一种，看依据、手风琴、大运都用它", /<\$\{Fold\} className="acc basis"/.test(terms) && /<\$\{Fold\} key=\$\{item\.id\} className="sa-row"/.test(ui) && /<\$\{Fold\} className="dy-fold"/.test(summary)
  && !/acc-head|sa-head|dy-head|basis-chev|sa-chev/.test(ui + css));
ok("底部面板 Sheet 在组件文件里", /^function Sheet\(/m.test(controls) && !/^function Sheet\(/m.test(form));
ok("主题和一生命书的依据合成一处，不在每节各挂一个", !/t\.basis && html`<\$\{Basis\}/.test(themesUi) && /<\$\{BasisAll\} parts=\$\{THEMES/.test(themesUi) && /if \(b\.basis\) return null/.test(life) && /<\$\{BasisAll\} parts=\$\{c\.sections/.test(life));
ok("性格卡里不放一生命书的购买", !/SummaryLife/.test(summary + life));
ok("测算页只在页尾问一次对得上", !/<\$\{Feedback\}/.test(summary) && /part="report"/.test(app) && !/<\$\{Feedback\}/.test(themesUi) && /<\$\{Feedback\}/.test(pair));
ok("颜色方位数字行业收在折叠里", /label="看颜色、方位、数字、行业"/.test(summary) && /颜色用在衣服、随身物件、家居上/.test(summary) && !/喜用神怎么用/.test(summary));
ok("年书是单独标签，跟在一生后面", /title: "一生" \}, \{ key: "book", title: "年书" \}/.test(app) && /p\.key !== "book" \|\| yearBook/.test(app) && !/年书/.test(app.slice(app.indexOf("<header"), app.indexOf("</header>"))));
ok("今天的购买卡不挡在四柱前面", /only="text"/.test(app) && /only="buy"/.test(app));
ok("年书便宜时原价划线放在现价前面，名字下面写预售截止和第二本价", /function packNote\(/.test(buy) && /<s>\$\{yuan\(was\)\}<\/s>/.test(buy) && /预售到 \$\{m\} 月 \$\{d\} 日/.test(buy) && !/原价 \$\{yuan\(sku\.fen\)\}/.test(buy));
ok("年书写第二本价，家人包写几张盘、每张多少（免得读成买几份送人）", /第二本起 \$\{yuan\(sku\.second\)\}/.test(buy) && /每张 \$\{yuan\(/.test(buy) && CATALOG.family3.name.startsWith("3 张盘") && CATALOG.family5.name.startsWith("5 张盘"));
const fontSizeOnScale = (sel, v) => /^var\(--fs-[a-z0-9]+\)$/.test(v) || /^clamp\(/.test(v) || /\.cycle\b|\.sum-seal\b/.test(sel) || (sel === "body" && v === "16px");
const nestedRadiusFromTokens = (v) => /^(calc|max)\(/.test(v) && /var\(--(seg-|r-)/.test(v) && !/\b(?!4px)\d+px/.test(v.replace(/\b1px\b/g, ""));
const radiusOnScale = (v) => nestedRadiusFromTokens(v) || v.split(/\s+/).every((p) => /^(0|50%|var\(--r-[a-z]+\)|var\(--r-inner\)|var\(--shell\))$/.test(p));
const outOfScale = [];
const stylesExceptBaseReset = readdirSync(join(root, "src/styles")).filter((f) => f.endsWith(".css") && f !== "00-base.css").map((f) => readFileSync(join(root, "src/styles", f), "utf8")).join("\n");
for (const m of stylesExceptBaseReset.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
  const sel = m[1].trim();
  for (const d of m[2].matchAll(/(?<![-\w])(font-size|border-radius):\s*([^;]+?)\s*(?:!important)?\s*(?:;|$)/g)) {
    const [, prop, v] = d;
    const fine = prop === "font-size" ? fontSizeOnScale(sel, v) : radiusOnScale(v);
    if (!fine) outOfScale.push(`${sel.split("\n").pop()} { ${prop}: ${v} }`);
  }
}
if (outOfScale.length) console.log("  清单以外的值：\n  " + outOfScale.join("\n  "));
ok("字号、圆角只用 sheji.css 里的几级", outOfScale.length === 0);
const looseMotion = [];
for (const m of stylesExceptBaseReset.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
  for (const d of m[2].matchAll(/(?<![-\w])(transition|animation)(-duration|-delay|-timing-function)?:\s*([^;]+?)\s*(?:!important)?\s*(?:;|$)/g)) {
    const v = d[3];
    if (v === "none" || /\binfinite\b/.test(v)) continue;
    const bare = v.replace(/var\(--[\w-]+(?:,\s*var\(--[\w-]+\))?\)/g, "").replace(/calc\([^)]*\)/g, (c) => (/var\(--dur-/.test(c) ? "" : c));
    if (/\d*\.?\d+m?s\b/.test(bare.replace(/(^|[\s,])0s\b/g, "")) || /cubic-bezier|linear\(|\bease(-in|-out|-in-out)?\b/.test(bare)) looseMotion.push(`${m[1].trim().split("\n").pop()} { ${d[1]}${d[2] || ""}: ${v} }`);
  }
}
if (looseMotion.length) console.log("  写死的时长或曲线：\n  " + looseMotion.join("\n  "));
ok("动效的时长和曲线只用 sheji.css 和弹簧变量", looseMotion.length === 0);
const pressOutside = [];
for (const f of readdirSync(join(root, "src/styles")).filter((x) => x.endsWith(".css") && x !== "00-motion.css")) {
  for (const m of readFileSync(join(root, "src/styles", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const sel = m[1].trim().split("\n").pop();
    const grows = /(?<![-\w])scale:(?!\s*none)|transform:[^;]*(scale\(|translateY\(-)/.test(m[2]);
    if (grows && /:(active|hover)\b/.test(sel)) pressOutside.push(`${f}: ${sel}`);
  }
}
if (pressOutside.length) console.log("  按压和悬停写在了别处：\n  " + pressOutside.join("\n  "));
ok("按下缩放只写在 00-motion.css，悬停不放大、不上浮", pressOutside.length === 0);
const looseHover = [];
for (const f of readdirSync(join(root, "src/styles")).filter((x) => x.endsWith(".css") && x !== "90-print.css")) {
  const outsideHoverMedia = readFileSync(join(root, "src/styles", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media\s*\(hover:\s*hover\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  for (const m of outsideHoverMedia.matchAll(/([^{}]*):hover\b[^{}]*\{/g)) looseHover.push(`${f}: ${m[0].trim().split("\n").pop()}`);
}
if (looseHover.length) console.log("  没包在 (hover: hover) 里的悬停：\n  " + looseHover.join("\n  "));
ok("悬停样式只给能悬停的设备，手机点完不停在悬停色", looseHover.length === 0);
const uiExceptSpringParams = readdirSync(join(root, "src/ui")).filter((f) => f.endsWith(".js") && f !== "35-motion.js").map((f) => readFileSync(join(root, "src/ui", f), "utf8")).join("\n");
const animateCalls = uiExceptSpringParams.replace(/\/\/[^\n]*/g, "").match(/\{ duration: \d+|easing: "(?!linear)[^"]*"/g) || [];
ok("脚本里的 animate() 也读 sheji.css 的时长和曲线", animateCalls.length === 0);
const looseSpace = [], looseZ = [];
for (const m of stylesExceptBaseReset.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
  const sel = m[1].trim().split("\n").pop();
  for (const d of m[2].matchAll(/(?<![-\w])((?:padding|margin)(?:-[a-z-]+)?|gap|row-gap|column-gap):\s*([^;]+?)\s*(?:!important)?\s*(?:;|$)/g)) {
    if (/(?<![\w.-])(?!1px|0px)\d+px/.test(d[2])) looseSpace.push(`${sel} { ${d[1]}: ${d[2]} }`);
  }
  for (const d of m[2].matchAll(/(?<![-\w])z-index:\s*([^;]+?)\s*(?:;|$)/g)) if (!/^(-?[012]|var\(--z-[a-z-]+\))$/.test(d[1])) looseZ.push(`${sel} { z-index: ${d[1]} }`);
}
if (looseSpace.length) console.log("  写死的间距：\n  " + looseSpace.join("\n  "));
ok("间距只用 sheji.css 的 --sp-*", looseSpace.length === 0);
if (looseZ.length) console.log("  层级：\n  " + looseZ.join("\n  "));
ok("跨块的层级只用 --z-*", looseZ.length === 0);
const widths = [...stylesExceptBaseReset.matchAll(/@media[^{]*?\((?:max|min)-width:\s*(\d+)px\)/g)].map((x) => x[1]);
ok("屏宽只分三档：420、599/600、1024", widths.length > 0 && widths.every((w) => ["420", "599", "600", "1024"].includes(w)));
ok("脚本里的屏宽也用这三档", !/matchMedia\("\((?:max|min)-width|useMedia\("\((?:max|min)-width/.test(ui));
const pageSrc = readFileSync(join(root, "try.html"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/\/\/[^\n]*/g, "");
ok("页面不再加载 Ant Design", !/antd/i.test(pageSrc) && !readdirSync(join(root, "vendor")).some((f) => /antd/.test(f)));
ok("付款弹窗里不再拿 --card 当圆角（--card 是卡片底色）", !/--card:\s*(max|calc|\d)/.test(css) && !/border-radius:[^;]*var\(--card\)/.test(css));
{
  const { createHash } = await import("node:crypto");
  const { REGIONS } = await import("../engine/regions.js");
  const page = readFileSync(join(root, "try.html"), "utf8");
  const hash = createHash("sha256").update(readFileSync(join(root, "engine/regions.js"))).digest("hex").slice(0, 10);
  ok("省市区表不打包进页面，地址带内容指纹", !/M\["regions"\]/.test(page) && page.includes(`window.BaziRegionsAt = "engine/regions.js?v=${hash}"`));
  const hz = REGIONS.find((p) => p.name === "浙江省").cities.find((c) => c.name === "杭州市").d.find((d) => d[0] === "西湖区");
  ok("默认出生地写死的经度和省市区表一样", form.includes(`lon: ${hz[1]} })`));
}
process.exit(failed ? 1 : 0);
