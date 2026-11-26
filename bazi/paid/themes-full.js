import { GAN, ZHI, solarTermUs, usToBeijing, dayGz, monthGzOf, phenologyOf } from "../engine/bazi-core.js";
import { BOOKS } from "../server/shelf-books.js";
import { opensWith } from "../engine/catalog.js";
import { contentEntry, themeIds } from "./content/index.js";
import { plateFull, plateChars } from "./plate-full.js";
import { signals, themesFree, comfortFree, ageBand, FAMILY_OF, FAMILY_PLAIN, POS_MEAN, heWith, chongWith, gzGods, ganEl, zhiEl } from "../engine/themes.js";
import { firstSay } from "./peek.js";

const LOW_BY = {
  比劫: "要多花力气的地方多半在同辈和开销：身边想要同一份资源的人多，财富容易流出去。守住财富、不轻易借贷合伙，专心做好一件事",
  食伤: "要多花力气的地方多半在想法太多、不太想受规矩约束。把精力放在作品上，说话前缓一缓，少一些正面冲突",
  财: "要多花力气的地方多半在财务和责任的压力：想要的多，担子也重。量力而行，先稳住现金，再求增加",
  官杀: "要多花力气的地方多半在压力和约束：事业上的考核、上面的要求变多。把它当成练本事的时候，累了就找人分担",
  印: "要多花力气的地方多半在想得多、做得少，或太依赖别人的安排。适合学习和沉淀，想好的事每天做一点",
};
const LIFE = (start) => start < 28 ? "正在起步，多试几条路，试错的代价最小"
  : start < 43 ? "正是担事的年纪，把力气花在最要紧的一两件事上"
  : start < 58 ? "经验积累够了，适合把本事沉淀下来、带一带后来的人"
  : "可以慢下来，多陪家人，做自己真正喜欢的事";
const hitsOf = (fav, gz) => [ganEl(gz[0]), zhiEl(gz[1])].filter((e) => fav.includes(e)).length;
const famOf = (god) => FAMILY_OF[god];
const ages = (d) => `${d.startAge}–${d.startAge + 9} 岁`;

function domains(rep, s, say) {
  const f = s.fam, c = f.财, st = f[s.spouse], v = rep.xiyong.verdict;
  const ids = themeIds(rep, s.sex);
  const free = themesFree(rep, s.sex);
  const para = (list) => [list.map(say).join("")];
  const star = s.spouse === "财" ? "财星" : "官杀";
  const pos = c.where.map((p) => `${p}（${POS_MEAN[p]}）`).join("、");
  const elders = `印是长辈老师，官杀是上级，食伤是晚辈下属。你的命盘里：印${f.印.level}、官杀${f.官杀.level}、食伤${f.食伤.level}`;
  return {
    career: { tendency: free.career.line, deep: para(ids.career),
      basis: `格局是${s.geju.name}，事业的底色从它来；再看${FAMILY_PLAIN.官杀}${f.官杀.level}、${FAMILY_PLAIN.食伤}${f.食伤.level}、${FAMILY_PLAIN.印}${f.印.level}，以及它们是不是你的喜用（${rep.xiyong.elements.join("、") || "这张命盘不下结论"}）。` },
    wealth: { tendency: free.wealth.line, deep: para(ids.wealth),
      basis: `财星${c.level}${c.where.length ? `，出现在${pos}` : ""}；正财约 ${c.zheng.toFixed(1)} 份、偏财约 ${c.pian.toFixed(1)} 份。你的日主算${v}，决定担不担得起财。` },
    love: { tendency: free.love.line, deep: para(ids.love),
      basis: `感情看两处：日支“${s.palace.zhi}”是配偶宫，看伴侣和相处的样子；${s.sex}命传统上看${star}，命盘里${st.level}。这是传统看法，现代关系不必对号入座。` },
    people: { tendency: free.people.line, deep: para([...ids.people, ...ids.peer]), book: para(ids.people),
      basis: `人际看四类十神：同类（比劫）是朋友同辈，${elders}、比劫${f.比劫.level}。`,
      bookBasis: `人际看三类十神：${elders}。同辈在“朋友”里讲。` },
  };
}

const CAREER_GOD = {
  比肩: "适合靠自己的本事站稳，独立接活、做专业", 劫财: "同行变多，适合和人合伙、拼实力",
  食神: "适合发挥手艺，把作品和口碑做起来", 伤官: "想突破、想换路，适合做创意、换赛道",
  正财: "适合踏踏实实做出业绩，收入稳步往上走", 偏财: "机会和人脉多，适合拓展业务、做副业",
  正官: "职位和责任有变化，适合谈晋升", 七杀: "挑战和压力变大，适合接难做的事、带团队",
  正印: "适合进修、考证，找一个好平台", 偏印: "适合钻研专门的技术，做别人做不来的事",
};
function loveGod(god, s) {
  const male = s.sex === "男";
  if (god === (male ? "正财" : "正官")) return "传统上是正缘的记号，适合认真谈一段、考虑长久的事";
  if (god === (male ? "偏财" : "七杀")) return "缘分变多，心动的人也多，想清楚自己要的是什么";
  const M = {
    比肩: male ? "朋友和事情占的时间多，多留时间给另一半" : "独立性变强，关系里的事多商量",
    劫财: male ? "身边对手多，感情里多一些坦诚和陪伴" : "朋友圈热闹，记得留些时间给两个人",
    食神: male ? "心情放松，适合一起吃喝玩乐、经营生活" : "心态松弛，相处更甜，日子过得有滋味",
    伤官: male ? "说话容易直，有分歧时先缓一缓再说" : "表达欲强，沟通时多照顾对方的感受",
    正财: "重视过日子，适合一起规划财务和家", 偏财: "社交和花销多，一起出去走走对感情好",
    正官: "事业的责任变重，别让忙碌冷落了感情", 七杀: "压力大的时候，别把情绪带回家",
    正印: "家里长辈的意见分量变重，多听也要有自己的主意", 偏印: "想独处的时候多，记得把心事说给对方听",
  };
  return M[god];
}
const WEALTH_GOD = {
  比肩: "靠自己获得收入，比较稳，但不容易一下子涨很多", 劫财: "开销和人情往来多，合伙、借贷先说清楚",
  食神: "手艺和口碑慢慢变成收入", 伤官: "靠点子和才华获得收入，适合开发副业",
  正财: "工资和稳定收入上涨的机会多，适合储蓄", 偏财: "额外和机会型收入多，进得快也要管好",
  正官: "收入跟着职位走，升职就是加薪", 七杀: "收入跟着压力来，担子重，回报也大",
  正印: "财富上求稳，适合学习、投资自己", 偏印: "适合靠专门的本事获得收入，不懂的东西别乱投",
};
const PEOPLE_GOD = {
  比肩: "同辈朋友多，适合结伴做事", 劫财: "身边对手多，合作前先谈好规则",
  食神: "人缘好、气氛轻松，适合带新人", 伤官: "话题多也容易说太直，提意见前先肯定对方",
  正财: "往来实在，靠信用积累好口碑", 偏财: "社交和资源往来多，人脉能变成机会",
  正官: "和上级打交道多，表现容易被看见", 七杀: "会遇到强势的人，守住分寸，不硬碰硬",
  正印: "容易遇到愿意指点你的长辈、老师", 偏印: "更想独处，少而精的几个朋友最要紧",
};
const MIND_GOD = {
  比肩: "心里想靠自己，别把求助当成示弱", 劫财: "好胜心会变强，比较的时候想想自己真正要的",
  食神: "心态松，享受当下，也给自己定一点目标", 伤官: "不服气的时候多，把劲用在做事上",
  正财: "求稳的心重，也给自己留一点试新事的空间", 偏财: "心思活、想法多，挑一两件事做深",
  正官: "容易在意别人的评价，做好自己比讨人喜欢重要", 七杀: "压力感强，记得给自己松一松",
  正印: "想被照顾、想安定，也要相信自己能行", 偏印: "想独处、想得深，别让念头困住自己",
};
const WEATHER_SHORT = ["这段宜蓄力，慢一点没关系", "这段宜稳进，有顺有卡", "这段宜进取，可以往前多走一步"];
function stages(rep, s) {
  const dayGan = rep.table.find((t) => t.key === "day").gan;
  const fav = rep.xiyong.elements;
  return rep.dayun.map((d) => {
    if (d.startAge + 9 < 18) return { ages: ages(d), gz: d.gz, now: d.isNow, career: "这段以学业和成长为主。", love: "这段以家庭和成长为主。", mind: null };
    const [g, z] = gzGods(dayGan, d.gz);
    const two = (by) => (by(g) === by(z) ? by(g) : `前 5 年${by(g)}；后 5 年${by(z)}`);
    const he = heWith(d.gz[1], s.palace.zhi) ? "。地支和配偶宫相合，感情容易有进展" : "";
    if (d.startAge >= 60) return { ages: ages(d), gz: d.gz, now: d.isNow, labels: ["生活", "身边的人"],
      career: two((x) => MONTH_DO_OLD[x][fav.includes(x === g ? ganEl(d.gz[0]) : zhiEl(d.gz[1])) ? 1 : 0]) + "。",
      love: two((x) => PEOPLE_OLD[x]) + "。",
      mind: (fav.length ? WEATHER_SHORT[hitsOf(fav, d.gz)] + "。" : "") + MIND_GOD[g] + "。" };
    return { ages: ages(d), gz: d.gz, now: d.isNow,
      career: two((x) => CAREER_GOD[x]) + "。",
      love: two((x) => loveGod(x, s)) + he + "。",
      mind: (fav.length ? WEATHER_SHORT[hitsOf(fav, d.gz)] + "。" : "") + MIND_GOD[g] + "。" };
  });
}

function comfort(rep, s) {
  const fav = rep.xiyong.elements;
  const dayGan = rep.table.find((t) => t.key === "day").gan;
  const base = comfortFree(rep);
  const lows = rep.dayun
    .filter((d) => (d.isNow || !rep.nowStep || d.index > rep.nowStep.index) && d.startAge + 9 >= 18)
    .map((d) => {
      const hits = fav.length ? hitsOf(fav, d.gz) : null;
      const clash = chongWith(d.gz[1], s.palace.zhi);
      if (hits !== 0 && !clash) return null;
      const fams = [...new Set(gzGods(dayGan, d.gz).map(famOf))];
      const notes = [];
      if (hits === 0) notes.push(`这段宜蓄力，同样的事要多花些力气。${fams.length === 1 ? LOW_BY[fams[0]] : `前 5 年${LOW_BY[fams[0]].replace("要多花力气的地方多半在", "要多花力气的地方在")}；后 5 年${LOW_BY[fams[1]].replace("要多花力气的地方多半在", "在")}`}。这时候${LIFE(d.startAge)}；心态上，${MIND_GOD[gzGods(dayGan, d.gz)[0]]}`);
      if (clash) notes.push("这段地支和你的配偶宫相冲，自己和亲密关系里变动多。变的时候先稳住自己，多和身边的人商量");
      return { ages: ages(d), gz: d.gz, now: d.isNow, note: notes.join("。") + "。" };
    }).filter(Boolean);
  const heavy = [...rep.wuxing].sort((a, b) => b.share - a.share).find((w) => !fav.includes(w.element) && w.share >= 0.28);
  const TOO_MUCH = {
    木: "一直学、一直计划却不落地", 火: "一直热闹、一直忙，停不下来", 土: "一直守着熟悉的、不敢动",
    金: "对自己和别人要求太严、太较真", 水: "一个人想太多、睡太晚",
  };
  const d = rep.nowStep;
  const letter = [
    `你的日主是${dayGan}，格局是${s.geju.name}。前面说的那些容易卡住你的地方，不是缺点，只是你太在乎。`,
    d && fav.length ? `你现在走在 ${d.startAge}–${d.startAge + 9} 岁这段大运里，它是“${["宜蓄力", "宜稳进", "宜进取"][hitsOf(fav, d.gz)]}”的时候。${["做事费力些，是这一段的特点，不是你做得不好。", "有顺有卡，卡住的那一块不代表全部。", "这段大环境帮你，眼下卡住多半是一时的。"][hitsOf(fav, d.gz)]}` : null,
    `八字把人生按 10 年一段来看，没有哪一段会一直不变。照顾好自己，多做让你缓过来的事，等下一段到来。`,
  ].filter(Boolean);
  return {
    stuck: base.stuck, ease: base.ease,
    restore: base.restore,
    less: heavy ? `你的命盘里${heavy.element}已经很多，累的时候少一点“${TOO_MUCH[heavy.element]}”，会轻松些。` : null,
    lows,
    letter,
  };
}

const bandOf = (chart) => ageBand(chart.birthYear, chart.currentYear);
const MONTH_JIE = [[315, "立春"], [345, "惊蛰"], [15, "清明"], [45, "立夏"], [75, "芒种"], [105, "小暑"],
  [135, "立秋"], [165, "白露"], [195, "寒露"], [225, "立冬"], [255, "大雪"], [285, "小寒"]];
const MONTH_DO = {
  比肩: ["事情多半要自己担，记得留点力气给自己", "适合自己拿主意，推进一件自己的事"],
  劫财: ["花费和人情往来多，大额开销缓一缓", "适合和人合作、比拼，主动去要"],
  食神: ["容易松懈，给自己定一个小目标", "适合做喜欢的事、出作品，也好好享受生活"],
  伤官: ["说话容易冲，重要的沟通先缓一缓", "想法多，适合提方案、做创意、表达自己"],
  正财: ["财富上求稳，按计划花", "适合踏实做事、谈薪水、把账理清楚"],
  偏财: ["机会多也要挑，拿不准的事先别投入资金", "外面的机会和人脉多，适合多见人、谈合作"],
  正官: ["规矩和要求多，把分内事做稳", "适合拿出成绩、考试考证，按流程推进"],
  七杀: ["压力偏大，重要的事别一个人担", "适合解决拖了很久的难题"],
  正印: ["容易想得多、做得少，学一点就用一点", "适合学习、充电，向前辈请教"],
  偏印: ["容易想太多，闷着的时候找人聊聊", "适合静下心钻研，换个角度想问题"],
};
const MONTH_DO_KID = {
  比肩: ["学习上多靠自己，累了也要说出来", "适合自己定计划，按自己的节奏学"],
  劫财: ["容易和同学比来比去，跟自己比就好", "适合和同学一起学，互相比一比更有劲"],
  食神: ["容易贪玩，先把作业做完再玩", "适合发展兴趣爱好，画画、音乐、运动都好"],
  伤官: ["说话容易冲，和老师、家长沟通先缓一缓", "想法多，适合写作文、做手工、表达自己"],
  正财: ["零花钱按计划花", "适合把学习计划排清楚，一步步完成"],
  偏财: ["和朋友玩得多，别耽误了正事", "适合多交朋友，参加集体活动"],
  正官: ["规矩多，按时完成作业就好", "适合多表现，考试容易出成绩"],
  七杀: ["压力偏大，难的题目去问老师", "适合攻下最难的那一科"],
  正印: ["容易想得多、学得少，学一点就复习一点", "适合安心读书，多向老师请教"],
  偏印: ["容易想太多，闷着的时候和家里人聊聊", "适合静下心钻研感兴趣的东西"],
};
const MONTH_DO_OLD = {
  比肩: ["事情别都自己担，让家里人帮忙", "适合自己拿主意，做一件一直想做的事"],
  劫财: ["花费和人情往来多，大额开销缓一缓", "适合约老朋友聚聚，多走动"],
  食神: ["闲下来时，每天出门走一走", "适合享受生活，做做饭、养养花"],
  伤官: ["说话容易急，和晚辈沟通先缓一缓", "适合把经验讲给晚辈听，写写回忆"],
  正财: ["财富上求稳，看不懂的理财不碰", "适合把家里的账和事理清楚"],
  偏财: ["别人推荐的“好机会”多留个心眼", "适合多出门见人，参加社区活动"],
  正官: ["手续多的事按流程办，不着急", "适合把手续、证件这类事办妥"],
  七杀: ["事情多的时候慢一点，别累着", "适合把拖了很久的事一次办完"],
  正印: ["容易想得多，多和家里人说说话", "适合读书学东西，和晚辈多来往"],
  偏印: ["容易一个人闷着，多出去走走", "适合安静地看书、写字、想想事"],
};
const PEOPLE_OLD = {
  比肩: "同辈老友多，常聚一聚，互相照应", 劫财: "和亲戚朋友往来多，财务的事先说清楚",
  食神: "和晚辈处得好，常在一起说说笑笑", 伤官: "说话直，和晚辈意见不同时先听听他们的",
  正财: "往来实在，家里人靠得住", 偏财: "社交多，老朋友和社区的聚会可以多去",
  正官: "在家里说话有分量，晚辈愿意听你的", 七杀: "家里的事常要你拿主意，别累着自己",
  正印: "晚辈愿意照顾你，好意可以大方接受", 偏印: "更想清静，少而精的几个老朋友最要紧",
};
const MONTH_CHONG = {
  kid: ["这个月和你的日支相冲，和家里人、朋友多沟通", "这个月和你的月支相冲，学习上的安排变动多，计划留点余地"],
  adult: ["这个月和你的日支相冲，家里和感情上多沟通、多体谅", "这个月和你的月支相冲，事业上变动多，计划留点余地"],
  old: ["这个月和你的日支相冲，和家里人多沟通、多体谅", "这个月和你的月支相冲，家里的安排变动多，凡事留点余地"],
};
const WEATHER = ["宜蓄力", "宜稳进", "宜进取"];
function months(rep, band = "adult") {
  const DO = band === "kid" ? MONTH_DO_KID : band === "old" ? MONTH_DO_OLD : MONTH_DO;
  const fav = rep.xiyong.elements;
  const day = rep.table.find((t) => t.key === "day");
  const monthZhi = rep.table.find((t) => t.key === "month").zhi;
  const y = rep.year.year;
  const g0 = ((GAN.indexOf(rep.year.gz[0]) % 5) * 2 + 2) % 10;
  const nowUs = Date.now() * 1000;
  const start = MONTH_JIE.map(([lon], i) => solarTermUs(i === 11 ? y + 1 : y, lon));
  start.push(solarTermUs(y + 1, 315));
  const md = (us) => { const b = usToBeijing(us); return `${b.year > y ? "明年 " : ""}${b.month} 月 ${b.day} 日`; };
  const list = MONTH_JIE.map(([, jie], i) => {
    const gz = GAN[(g0 + i) % 10] + ZHI[(2 + i) % 12];
    const [gg, zg] = gzGods(day.gan, gz);
    const [ge, ze] = [ganEl(gz[0]), zhiEl(gz[1])];
    const hits = [ge, ze].filter((e) => fav.includes(e)).length;
    const a = DO[gg][fav.includes(ge) ? 1 : 0], b = DO[zg][fav.includes(ze) ? 1 : 0];
    const one = band === "adult" ? contentEntry(`month.${zg}.${gg}.one`)?.body.replace(/。$/, "") : null;
    const notes = [one || (a === b ? a : `${b}。另外，${a}`)];
    if (chongWith(gz[1], day.zhi)) notes.push(MONTH_CHONG[band][0]);
    if (chongWith(gz[1], monthZhi)) notes.push(MONTH_CHONG[band][1]);
    const lastDay = start[i + 1] - 86400e6;
    return {
      gz, jie, from: md(start[i]), to: md(lastDay),
      now: nowUs >= start[i] && nowUs < start[i + 1],
      weather: fav.length ? WEATHER[hits] : null, hits,
      note: notes.join("。") + "。",
    };
  });
  return {
    year: y, gz: rep.year.gz,
    best: fav.length ? list.filter((m) => m.hits === 2).map((m) => `${m.from}–${m.to}`) : [],
    slow: fav.length ? list.filter((m) => m.hits === 0).map((m) => `${m.from}–${m.to}`) : [],
    list,
  };
}

const COMBO_ORDER = ["伤官见官", "官杀混杂", "枭神夺食", "比劫夺财", "财多身弱", "伤官配印", "食神制杀", "杀印相生", "食伤生财", "财官相生"];
const COMBO_TEXT = {
  伤官见官: { what: "伤官和正官同时透在天干上：一边是想说就说、想改就改，一边是守规矩、顾体面。", life: "你常在“该不该说”“要不要照规矩来”之间来回，和上级、制度容易有摩擦，也最能看出哪里不合理。", use: "把意见变成方案再提；挑能容得下新想法的地方，你的直言就是优势。" },
  官杀混杂: { what: "正官和七杀同时透在天干上：规矩和压力从不同方向一起来。", life: "你常同时被几方面要求，容易觉得左右为难、心累。", use: "分清哪件最要紧，先做好一件；次要的要求，可以说“晚一点”。" },
  枭神夺食: { what: "偏印压着食神：想得多、顾虑多，会压下享受和表达的兴致。", life: "你常在想好之前就先担心，做喜欢的事也容易半途泄气。", use: "先做，再想；给自己留一段只管开心、不问意义的时间。" },
  比劫夺财: { what: "比劫多，命盘里又有财星：身边同辈多，财富容易被分走。", life: "朋友、合伙、人情往来常让财富流出去，你也不好意思拒绝。", use: "财务的事先说清楚，借钱、合伙定好规矩，交情才长久。" },
  财多身弱: { what: "财星多，你的日主又偏弱：机会和诱惑多，力气不一定接得住。", life: "你常看到很多机会，什么都想抓，结果累着自己。", use: "量力而行，先把本事练足，或者找可靠的人一起做。" },
  伤官配印: { what: "伤官有印星托着：聪明锋利，又有学识和分寸垫底。", life: "你说话做事有棱角，但不冒失，常被看作有本事也有分寸的人。", use: "适合靠专业立身，把想法沉淀成作品、文章、方法。" },
  食神制杀: { what: "食神管住七杀：压力来了，你习惯用手艺和好心态把它化掉。", life: "越是难缠的局面，你越能不慌不忙地找到办法，旁人会觉得你举重若轻。", use: "压力大时别硬碰，回到自己擅长的事上，往往就解开了。" },
  杀印相生: { what: "七杀有印星化着：压力能变成学识和本事。", life: "你经过的难事，常常变成后来的底气；越难的阶段，学到的越多。", use: "压力大时多学、多请教，把难事当成练本事。" },
  食伤生财: { what: "食伤连着财星：手艺和点子能直接变成收入。", life: "你做得好的东西，往往有人愿意购买。", use: "把擅长的事做成拿得出手的东西，作品、服务都行。" },
  财官相生: { what: "财星连着官星：财富和位置能互相带动。", life: "你做出成绩，位置会跟着上去；位置上去，收入也跟着涨。", use: "选和成绩挂钩、上升路径清楚的地方。" },
};
const COMBO_USE_BAND = {
  kid: "这是性格里的一种倾向，现在还在慢慢长成，家里人多鼓励、少比较就好。",
  old: "这一点你多半早就体会过，现在可以把经验讲给晚辈听。",
};
const STEM_POS = { year: "年干", month: "月干", hour: "时干" };
const ZHI_POS = { year: "年支", month: "月支", day: "日支", hour: "时支" };
function combos(rep, s, band) {
  const f = s.fam;
  const stems = {}, mains = {};
  for (const t of rep.table) {
    if (t.unknown) continue;
    if (t.key !== "day") (stems[t.shishen] ||= []).push(`${STEM_POS[t.key]}“${t.gan}”`);
    (mains[t.cangShishen[0]] ||= []).push(`${ZHI_POS[t.key]}“${t.zhi}”`);
  }
  const tou = (g) => !!stems[g];
  const has = (g) => !!(stems[g] || mains[g]);
  const at = (g) => [...(stems[g] || []), ...(mains[g] || [])][0];
  const first = (...gs) => gs.find(has);
  const where = (...gs) => gs.filter(Boolean).map((g) => `${at(g)}是${g}`).join("，");
  const weak = ["身弱", "中和偏弱"].includes(rep.xiyong.verdict);
  const found = {
    伤官见官: tou("伤官") && tou("正官") && where("伤官", "正官"),
    官杀混杂: tou("正官") && tou("七杀") && where("正官", "七杀"),
    枭神夺食: has("偏印") && has("食神") && f.印.pian >= f.食伤.zheng && where("偏印", "食神"),
    比劫夺财: f.比劫.level === "多" && f.财.score > 0 && where(first("劫财", "比肩"), first("偏财", "正财")),
    财多身弱: f.财.level === "多" && weak && `财星约 ${f.财.score.toFixed(1)} 份，你的日主算${rep.xiyong.verdict}`,
    伤官配印: has("伤官") && (has("正印") || has("偏印")) && where("伤官", first("正印", "偏印")),
    食神制杀: has("食神") && has("七杀") && where("食神", "七杀"),
    杀印相生: has("七杀") && (has("正印") || has("偏印")) && where("七杀", first("正印", "偏印")),
    食伤生财: f.食伤.score >= 1 && f.财.score >= 1 && (has("食神") || has("伤官")) && (has("正财") || has("偏财")) && where(first("食神", "伤官"), first("正财", "偏财")),
    财官相生: f.财.score >= 1 && f.官杀.score >= 1 && (has("正财") || has("偏财")) && (has("正官") || has("七杀")) && where(first("正财", "偏财"), first("正官", "七杀")),
  };
  return COMBO_ORDER.filter((n) => found[n]).slice(0, 3).map((n) => ({
    name: n, where: found[n] + "。", ...COMBO_TEXT[n], use: COMBO_USE_BAND[band] || COMBO_TEXT[n].use,
  }));
}

const DAY_DO = {
  比肩: ["事情多半要自己来，量力而行", "适合自己拿主意，把一件事做下去"],
  劫财: ["容易冲动消费，想买的东西先放一放", "适合找人一起做事，有人陪更有劲"],
  食神: ["不想动的时候，先做完一件小事再休息", "适合做喜欢的事，吃顿好的犒劳自己"],
  伤官: ["说话容易冲，想说的话先在心里过一遍", "适合表达想法，写点东西、提个建议"],
  正财: ["花费按计划来", "适合踏实做事，把手上的账理一理"],
  偏财: ["别人推荐的“机会”先别急着答应", "适合多见人、多聊天，消息会带来机会"],
  正官: ["按部就班就好，规矩照着走就行", "适合处理正式的事，办手续、交材料"],
  七杀: ["压力偏大，给自己留点喘气的时间", "适合解决一件拖了很久的事"],
  正印: ["容易想得多，先做一点再说", "适合学东西、看书，向人请教"],
  偏印: ["闷着的时候出去走走", "适合安静下来想事情，换个角度看"],
};
const MONTH_BOOK = { 比肩: "walden", 劫财: "shishuo", 食神: "xianqing", 伤官: "cihua", 正财: "fusheng", 偏财: "menghua", 正官: "laolao", 七杀: "yongqi", 正印: "renzhi", 偏印: "youji" };
export function todayOf(rep, { preview = false, now = Date.now() } = {}) {
  const fav = rep.xiyong.elements;
  const day = rep.table.find((t) => t.key === "day");
  const b = usToBeijing(now * 1000);
  const gz = dayGz(b.year, b.month, b.day);
  const [gg, zg] = gzGods(day.gan, gz);
  const [ge, ze] = [ganEl(gz[0]), zhiEl(gz[1])];
  const hits = [ge, ze].filter((e) => fav.includes(e)).length;
  const x = DAY_DO[zg][fav.includes(ze) ? 1 : 0], y = DAY_DO[gg][fav.includes(ge) ? 1 : 0];
  const read = (id) => contentEntry(id, { preview })?.body;
  const { hou, term } = phenologyOf(b.year, b.month, b.day);
  const bookId = MONTH_BOOK[gzGods(day.gan, monthGzOf(b.year, b.month, b.day))[1]];
  const note = [
    read(`today.hou.${hou}`),
    read(`today.god.${gg}.${zg}`) || (x === y ? x : `${x}。另外，${y}`) + "。",
    chongWith(gz[1], day.zhi) && "今天和你的日支相冲，和亲近的人说话多留余地。",
  ].filter(Boolean).join("");
  return { date: `${b.month} 月 ${b.day} 日`, gz, weather: fav.length ? WEATHER[hits] : null, hits, note, term, book: { id: bookId, name: BOOKS[bookId] } };
}

export function themesFull(rep, sex, chart, { preview = false } = {}) {
  const s = signals(rep, sex);
  const say = (id) => contentEntry(id, { preview })?.body || "";
  const out = {
    ...domains(rep, s, say),
    stages: stages(rep, s),
    comfort: comfort(rep, s),
    today: todayOf(rep, { preview }),
    combos: combos(rep, s, bandOf(chart)),
    months: months(rep, bandOf(chart)),
    hourUnknown: s.hourUnknown,
  };
  out.plateChars = plateChars(plateFull(rep));
  return out;
}

const HAN = /[\u4e00-\u9fff]/g;
function hanCount(value) {
  if (typeof value === "string") return (value.match(HAN) || []).length;
  if (Array.isArray(value)) return value.reduce((n, v) => n + hanCount(v), 0);
  return 0;
}
export function roundChars(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return 0;
  return Math.round(x);
}
function themeChars(t) {
  if (!t) return 0;
  return hanCount(t.deep) + hanCount(t.basis);
}
function stageChars(s) {
  return s ? hanCount(s.career) + hanCount(s.love) + hanCount(s.mind) : 0;
}
export function paidSize(full) {
  if (!full) return {};
  const stages = full.stages || [];
  const now = stages.find((s) => s.now) || stages[0];
  const themes = themeChars(full.career) + themeChars(full.wealth) + themeChars(full.love) + themeChars(full.people);
  const months = (full.months?.list || []).reduce((n, row) => n + hanCount(row.note) + hanCount(row.weather), 0);
  const today = hanCount(full.today?.note);
  const bookBody = stages.reduce((n, s) => n + stageChars(s), 0)
    + (full.combos || []).reduce((n, c) => n + hanCount(c.what) + hanCount(c.life), 0)
    + hanCount(full.comfort?.letter);
  return {
    decade: roundChars(stageChars(now) + themes + months),
    book: roundChars(bookBody + themes + months + (full.plateChars || 0)),
    themes: roundChars(themes),
    year: roundChars(months),
    today: roundChars(today),
    month: roundChars(today + months),
  };
}

function peekTheme(t) {
  return { deep: (t?.deep || []).slice(0, 1).map(firstSay) };
}
function peekStage(s) {
  return { ages: s.ages, gz: s.gz, now: !!s.now, career: firstSay(s.career), love: firstSay(s.love), mind: firstSay(s.mind) };
}
function peekToday(t) {
  const note = firstSay(t?.note);
  return note ? { note } : null;
}
export function themesPeek(full) {
  const written = (full.stages || []).filter((s) => s?.career);
  const stages = [...written.filter((s) => s.now), ...written.filter((s) => !s.now).slice(0, 2)].map(peekStage);
  const today = peekToday(full.today);
  return {
    career: peekTheme(full.career),
    wealth: peekTheme(full.wealth),
    love: peekTheme(full.love),
    people: peekTheme(full.people),
    months: { list: (full.months?.list || []).slice(0, 3).map((row) => ({ gz: row.gz, from: row.from, to: row.to, now: !!row.now, note: firstSay(row.note) })) },
    stages,
    ...(today ? { today } : {}),
  };
}

export function themesFor(full, skus) {
  const set = new Set(skus);
  const out = themesPeek(full);
  if (opensWith(set, "year") && full.months) out.months = full.months;
  if (opensWith(set, "today") && full.today) out.today = full.today;
  if (opensWith(set, "themes")) {
    out.career = full.career;
    out.wealth = full.wealth;
    out.love = full.love;
    out.people = full.people;
  }
  if (opensWith(set, "book")) {
    out.stages = full.stages;
    out.combos = full.combos;
    out.comfort = full.comfort;
  } else if (opensWith(set, "decade")) {
    const s = full.stages?.find((x) => x.now) || full.stages?.[0];
    out.stages = s ? [s] : [];
  }
  return out;
}
