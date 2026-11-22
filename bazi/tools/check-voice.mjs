// 正文验收：写成看过这张命盘的人在说话。每一句都要从命盘来，不留建议，不猜，不回看，
// 不拿天气、吃饭、睡觉、聚会这类和命盘无关的生活细节凑情形，不在正文里报十神、讲分析过程。
// 规则只写在这里一处：test-content.mjs 用它检查改写过的素材层，写稿时也可以直接查一份 Markdown：
//   node tools/check-voice.mjs "../../Claude 工作/某某-样稿.md"
// Markdown 里有“**改写**”的，只查改写那几段；没有的查全文。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 教读者怎么看盘、从哪里数、看哪里就知道的句子。词典（engine/terms.js）也查这一条
export const READING = /就从这|从这[五几两]种|从它出发|最能看出|这里数|用来看|拿来看|就用它|^看(生肖|命盘|八字|日支|五行|十神)|(命盘|四柱|八字|纳音|生肖|日支|月支|年支|年柱|月柱|日柱|时柱|五行|十神)[^。，；：]{0,5}(看|里数)/;

export const VOICE_RULES = [
  ["留了建议或作业", /可以|不妨|记得|试着|建议|最好|别忘|每周|每天|每个?月|每年|定一个|列一张|写下来|说一说|谈一谈|先.{1,20}再/],
  ["猜测", /可能|也许|或许|大概|说不定|多半/],
  ["回看或许诺结果", /回头看|回来看|回来读|到了年底|十年结束时|你会发现|就会|就能|才能|会更|更容易被|是值得的/],
  ["和命盘无关的生活细节", /最热|最冷|天热|天冷|天气|季节|换季|春天|夏天|秋天|冬天|[一二三四五六七八九十\d]+月到[一二三四五六七八九十\d]+月|胃口|吃饭|三餐|饭局|聚餐|聚会|吃喝|睡得|睡眠|早睡|晚睡|熬夜|作息/],
  ["正文报十神或套话", /对你是|和你相同|常常要想的是/],
  ["交代分析过程", /盘里|命盘放在一起|依据/],
  // 不教读者怎么看盘：“命盘里哪一行多、哪一行少，就从这五种里数”“两个人的日支合不合，最能看出……”这类句子不写（2026-11-22 定）
  ["教读者怎么看盘", READING],
];

// 不查的层：七十二候按日期取、年书节气按月支取，写的就是物候本身，不查“和命盘无关的生活细节”（2026-11-22 定）
export const VOICE_SKIP = { "today.hou.": ["和命盘无关的生活细节"], "yb.jq.": ["和命盘无关的生活细节"] };

const sentencesOf = (text) => String(text || "").replace(/\n+/g, "").split(/(?<=[。！？])/).map((s) => s.trim()).filter(Boolean);

// 返回不过关的句子：[{ rule, sentence }]。id 是素材的 id，用来跳过 VOICE_SKIP 里的规则
export function voiceProblems(text, id = "") {
  const skip = Object.entries(VOICE_SKIP).filter(([p]) => id.startsWith(p)).flatMap(([, rules]) => rules);
  const out = [];
  for (const sentence of sentencesOf(text)) for (const [rule, re] of VOICE_RULES) if (!skip.includes(rule) && re.test(sentence)) out.push({ rule, sentence });
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error("用法：node tools/check-voice.mjs <文件.md>"); process.exit(2); }
  const md = readFileSync(file, "utf8");
  const parts = md.includes("**改写**")
    ? md.split(/\n## /).slice(1).map((sec) => [sec.split("\n")[0], (sec.split("**改写**")[1] || "").split(/\n---|\n## /)[0]]).filter(([, t]) => t.trim())
    : [["全文", md]];
  let bad = 0;
  for (const [name, text] of parts) for (const p of voiceProblems(text)) { bad++; console.log(`${name}｜${p.rule}｜${p.sentence}`); }
  console.log(bad ? `\n${bad} 句不过关` : "全部通过");
  process.exit(bad ? 1 : 0);
}
