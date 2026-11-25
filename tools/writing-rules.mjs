const BODY_FIX = "过程用读取、生成、输入、输出、筛选、冲突；担责任写“担事”“担着”；心里有话写“没说出口”“一直放在心里”。真的在说吃饭照常写";

export const WORD_RULES = [
  {
    name: "身体感动词",
    words: ["盯", "啃", "喂", "喷", "吐", "筛", "撞", "憋", "绷", "扛", "砸", "拽", "咬", "揪", "掐", "捅"],
    except: /筛选|吐鲁番/g,
    fix: BODY_FIX,
    bad: "有话一直憋着，只能自己扛着。",
    good: "先筛选要做的事。",
  },
  {
    name: "身体感动词",
    words: ["吃"],
    where: "product",
    except: /吃(饭|顿|点|喝|完|的东西|东西|七分|一顿|好的|饱|早饭|午饭|晚饭|药|食)|好吃|多吃|少吃|吃吃/g,
    fix: BODY_FIX,
    bad: "这个问题让你吃不消。",
    good: "先一起好好吃顿饭。",
  },
  {
    name: "对立的说法",
    words: ["争", "抢", "吵", "较劲", "顶回去", "顶嘴", "斗气", "斗嘴"],
    fix: "同行多写“对手多”“做同样事情的人多”；好胜写“好胜心强”“和人比”；想要写“想要”“去谈”；意见不同写“有分歧”“各说各的”",
    bad: "两个人为这件事吵了一架。",
    good: "两个人在这件事上有分歧。",
  },
  {
    name: "禁用词",
    words: ["立即", "限时", "最划算", "早鸟", "开运", "化解", "一定会", "必然", "克夫", "克妻", "大凶"],
    except: /[上下]限时/g,
    fix: "促销词删掉，页面保持慢、安静；不预言、不打包票，写成具体情形",
    bad: "限时开运，一定会转好。",
    good: "这一年事业上的变动多在下半年。",
  },
  {
    name: "负面标签",
    words: ["读书的料", "不好管", "没出息", "不够踏实", "一事无成", "控制欲强"],
    fix: "不贴标签，写成情况描述，如“基础有时还没有打完整”“你做事总先动手”",
    bad: "你不是读书的料。",
    good: "分数只能看出一部分。",
  },
  {
    name: "领域词",
    words: ["钱上", "工作上", "赚钱", "能亏多少"],
    except: /[花挣借小大]钱上/g,
    where: "product",
    fix: "领域写事业、财富、感情、健康；账务写财务、资金、费用、收入。“借钱”“零花钱”照常写",
    bad: "这几年工作上变动多，赚钱靠自己。",
    good: "这几年事业上变动多，收入靠自己。",
  },
  {
    name: "模板句",
    words: ["这十年的好处", "难处在于", "这个年纪", "具体来说", "总的来说", "换句话说"],
    patterns: [/不是[^。；，！？\n]{0,20}，?而是/g, /这[一十几][段年]+留下的是/g],
    where: "product",
    fix: "删掉分析模板和升华句，直接写这个人遇到的情形",
    bad: "这十年的好处是稳。不是你不努力，而是时机未到。",
    good: "这十年事业上换过两次方向，都在三十五岁以前。",
  },
  {
    name: "提到 AI 起草",
    words: ["人工智能工具", "AI 起草", "AI 整理", "AI 生成", "AI 写的"],
    fix: "对外文字不写用过 AI，删掉这句",
    bad: "本页内容由 AI 整理。",
    good: "不把命盘交给人工智能模型。",
  },
];

const blank = (s) => s.replace(/[^\n]/g, "　");

export function wordHits(text, { scope = "draft", allow = [] } = {}) {
  const out = [];
  for (const rule of WORD_RULES) {
    if (rule.where === "product" && scope === "site") continue;
    const plain = rule.except ? String(text).replace(rule.except, blank) : String(text);
    for (const word of rule.words) {
      if (allow.includes(word)) continue;
      for (let i = plain.indexOf(word); i !== -1; i = plain.indexOf(word, i + word.length)) out.push({ rule: rule.name, word, index: i, fix: rule.fix });
    }
    for (const re of rule.patterns || []) for (const m of plain.matchAll(re)) out.push({ rule: rule.name, word: m[0], index: m.index, fix: rule.fix });
  }
  return out.sort((a, b) => a.index - b.index);
}

export function selfCheck() {
  return WORD_RULES.filter((r) => !wordHits(r.bad).some((h) => h.rule === r.name) || wordHits(r.good).some((h) => h.rule === r.name)).map((r) => r.name);
}
