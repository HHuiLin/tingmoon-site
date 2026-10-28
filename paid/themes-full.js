// 四个生活主题的完整版（付费内容）。只在服务器上运行，不会发到网站上。
// 每个主题：倾向、优势、可以留意的地方、建议、依据、重点大运、今年；另给每 10 年的事业和感情。
// 语气规矩同 engine/themes.js：只说倾向和建议，不打包票；不写健康和离婚、灾祸这类判断。

import { signals, themesFree, FAMILY_OF, FAMILY_PLAIN, POS_MEAN, PALACE, heWith, chongWith, gzGods, ganEl, zhiEl } from "../engine/themes.js";

// 大运、流年里出现某一类十神时，各主题多出来的事
const CAREER_BY = {
  官杀: "职位和责任有变化，适合争取晋升、承担更大的事",
  食伤: "适合做作品、换赛道、展示才华",
  财: "重视业绩和回报，适合做出看得见的成绩",
  印: "适合进修、考证、找一个好平台",
  比劫: "适合合作、独立门户、拓展人脉",
};
const WEALTH_BY = {
  财: "进账的机会变多，适合把握，也要管好",
  食伤: "靠本事和作品带来收入，适合开发副业",
  官杀: "收入跟着职位和责任走",
  印: "钱上求稳，适合存钱、学习、投资自己",
  比劫: "开销和人情往来多，合伙、借贷要先说清楚",
};
const PEOPLE_BY = {
  比劫: "同辈、朋友往来多，适合结伴做事",
  印: "容易遇到愿意指点你的长辈、老师",
  食伤: "人缘好、话题多，适合带团队、带新人",
  官杀: "和上级、权威打交道多，表现容易被看见",
  财: "应酬和资源往来多，人脉能变成机会",
};
function loveBy(fam, s) {
  if (fam === s.spouse) return "缘分变多：单身容易遇到合适的人，有伴的关系更进一步";
  if (s.sex === "男" && fam === "比劫") return "陪伴的时间容易被事情和朋友占满，多留时间给另一半";
  if (s.sex === "女" && fam === "食伤") return "表达欲强，沟通时多照顾对方的感受";
  if (fam === "印") return "家庭和长辈的意见分量变重";
  return "感情节奏平稳，按自己的步调来";
}

const CAREER_STRENGTH = {
  正官: "守规矩、靠得住，容易被上级托付重要的事", 七杀: "抗压、敢拍板，越难的局面越能镇住",
  正财: "踏实、算得清账，经营一件事有耐心", 偏财: "眼光活、会抓机会，擅长把人和资源连起来",
  正印: "学得进、沉得住，专业功底扎实", 偏印: "直觉准、能钻研，常有别人想不到的点子",
  食神: "手艺好、口碑稳，做喜欢的事时最出彩", 伤官: "有创意、敢表达，能把想法变成作品",
  比肩: "独立、有主见，不太依赖别人也能做成事", 劫财: "冲劲足、好胜心强，认准的事能拼到底",
};
const CAREER_CAUTION = {
  正官: "太求稳妥时，可能错过需要冒一点险的机会", 七杀: "弦绷得太紧，记得给自己和团队留喘息的余地",
  正财: "过于求稳时，可能错过新的方向", 偏财: "摊子铺得快，要留意精力和现金跟不跟得上",
  正印: "等人推一把的时候多，机会来了要自己先迈步", 偏印: "想得多、做得少时，先把一个想法做出来",
  食神: "舒服的节奏里待久了，动力会慢下来", 伤官: "和规矩起冲突时，先想清楚值不值得",
  比肩: "什么都自己扛会累，学会分给别人", 劫财: "冲之前先停一秒，劲会用得更准",
};

const famOf = (god) => FAMILY_OF[god];
const ages = (d) => `${d.startAge}–${d.startAge + 9} 岁`;
const POS_CHAR = { 年: "年柱", 月: "月柱", 日: "日柱", 时: "时柱" };

// 从现在这段起，往后找和这个主题有关的大运；最多 4 段
function periods(rep, s, els, extra) {
  const fav = rep.xiyong.elements;
  return rep.dayun.filter((d) => d.isNow || (rep.nowStep ? d.index > rep.nowStep.index : true)).map((d) => {
    const parts = [];
    const [ge, ze] = [ganEl(d.gz[0]), zhiEl(d.gz[1])];
    const hit = els.filter((e) => e === ge || e === ze);
    if (hit.length) {
      const good = hit.filter((e) => fav.includes(e));
      parts.push(good.length ? `这段有${good[0]}，正好是你的喜用，宜主动争取`
        : `这段${hit[0]}的力量变强，它不是你的喜用，宜稳着来、先打基础`);
    }
    const ex = extra ? extra(d) : null;
    if (ex) parts.push(ex);
    return parts.length ? { ages: ages(d), gz: d.gz, now: d.isNow, note: parts.join("；") } : null;
  }).filter(Boolean).slice(0, 4);
}

// 今年：流年天干主上半年，地支主下半年（传统说法）
function yearLine(rep, by) {
  const [g, z] = gzGods(rep.table.find((t) => t.key === "day").gan, rep.year.gz).map(famOf);
  return g === z ? `${rep.year.year} 年：${by(g)}。`
    : `${rep.year.year} 年上半年${by(g)}；下半年${by(z)}。`;
}

function career(rep, s) {
  const f = s.fam, god = s.geju.god;
  const strengths = [CAREER_STRENGTH[god]];
  const cautions = [CAREER_CAUTION[god]];
  const advice = [];
  if (f.食伤.score && f.财.score) strengths.push("食伤和财星都有：手艺和点子能直接变成成绩和收入");
  if (f.官杀.score && f.印.score) strengths.push("官杀和印都有：压力能被学识托住，适合在专业体系里往上走");
  if (f.官杀.level === "多" && !f.官杀.fav) cautions.push("约束你的力量多又不是喜用：选工作时看重环境宽不宽松，别把自己放进层层管控里");
  if (f.比劫.level === "多") cautions.push("同类多：同一个位置竞争的人也多，拿出别人替代不了的本事");
  for (const [fam, text] of [["官杀", "官杀是你的喜用：承担责任、接受考核，反而让你成长更快"],
    ["食伤", "食伤是你的喜用：多做、多发表、多展示，作品就是你的名片"],
    ["印", "印是你的喜用：学历、证书、平台背书对你特别加分"],
    ["财", "财是你的喜用：选和业绩、回报挂钩的位置，干劲更足"],
    ["比劫", "比劫是你的喜用：和伙伴一起做，比单打独斗顺"]]) {
    if (f[fam].fav) advice.push(text);
  }
  if (!advice.length) advice.push("先找到一件自己愿意做十年的事，再在里面找位置");
  const els = [...new Set([f.官杀.el, f[famOf(god)].el])];
  return {
    tendency: themesFree(rep, s.sex).career.line,
    strengths, cautions, advice,
    basis: `格局是${s.geju.name}，事业的底色从它来；再看${FAMILY_PLAIN.官杀}${f.官杀.level}、${FAMILY_PLAIN.食伤}${f.食伤.level}、${FAMILY_PLAIN.印}${f.印.level}，以及它们是不是你的喜用（${rep.xiyong.elements.join("、") || "这张命盘不下结论"}）。`,
    periods: periods(rep, s, els),
    year: yearLine(rep, (x) => CAREER_BY[x]),
  };
}

function wealth(rep, s) {
  const f = s.fam, c = f.财, v = rep.xiyong.verdict;
  const strong = v === "身强" || v === "中和偏强";
  const strengths = [], cautions = [], advice = [];
  if (c.level === "无") {
    strengths.push("不被钱牵着走，选事情时更看重意义和兴趣");
    advice.push(f.食伤.score ? "命盘里有食伤：把手艺和作品做好，收入会跟着来" : "把专业做深，让收入跟着本事走");
  } else {
    if (strong) strengths.push(c.level === "多" ? "你担得起财：财星多反而是动力，机会来了接得住" : "你担得起财：机会来了接得住");
    else if (c.level === "多") cautions.push("财多而你偏弱：机会不少，但要量力而行，适合和可靠的人合作，或先把本事练足");
    if (c.zheng >= c.pian) { strengths.push("正财为主：收入稳定，攒得住钱"); cautions.push("过于求稳时，可能错过新的机会"); }
    else { strengths.push("偏财为主：对机会敏感，适合多条收入来源"); cautions.push("来得快也去得快，给自己留一份不动的底"); }
    if (f.食伤.score) strengths.push("食伤生财：点子和手艺能变成钱");
  }
  if (f.比劫.level === "多") cautions.push("同类多：人情、合伙、借贷容易让钱流出去，先把规矩立好");
  advice.push(c.fav ? "财是你的喜用：可以主动争取加薪、谈合作、开源" : "财不是你的喜用：赚钱先求稳，别为了钱透支自己");
  const pos = c.where.map((p) => `${p}（${POS_MEAN[p]}）`).join("、");
  return {
    tendency: themesFree(rep, s.sex).wealth.line,
    strengths, cautions, advice,
    basis: `财星${c.level}${c.where.length ? `，出现在${pos}` : ""}；正财约 ${c.zheng.toFixed(1)} 份、偏财约 ${c.pian.toFixed(1)} 份。你的日主算${v}，决定担不担得起财。`,
    periods: periods(rep, s, [c.el]),
    year: yearLine(rep, (x) => WEALTH_BY[x]),
  };
}

function love(rep, s) {
  const f = s.fam, st = f[s.spouse], dz = s.palace.zhi;
  const star = s.spouse === "财" ? "财星" : "官杀";
  const strengths = [`配偶宫坐${s.palace.god}：${PALACE[s.palace.god]}`];
  const cautions = [], advice = [];
  const STAR_LEVEL = {
    无: `命盘里${star}不明显：感情多靠缘分和用心经营，不必急着用条件筛人`,
    少: `${star}不多：感情专一，宁缺毋滥`,
    适中: `${star}适中：感情上不缺缘分`,
    多: `${star}多：异性缘好、选择多，想清楚自己要什么，比挑更重要`,
  };
  (st.level === "多" ? cautions : strengths).push(STAR_LEVEL[st.level]);
  if (st.zheng && st.pian) cautions.push(`${s.sex === "男" ? "正财、偏财" : "正官、七杀"}都有：容易遇到不同类型的人，先想清楚要的是安稳还是心动`);
  for (const x of rep.ganzhi.filter((x) => x.part === "支" && x.where.includes("日"))) {
    const other = [...x.where].filter((c) => c !== "日").map((c) => POS_CHAR[c]).join("、");
    if (x.kind === "合") strengths.push(`配偶宫和${other}相合：重感情，牵绊深`);
    if (x.kind === "冲") cautions.push(`配偶宫和${other}相冲：生活节奏多变，相处时多留沟通的时间`);
  }
  if (s.romance.includes("桃花")) strengths.push("命带桃花：有魅力、人缘好");
  if (s.romance.includes("红鸾")) strengths.push("命带红鸾：传统上是婚恋喜事的记号");
  advice.push(st.fav ? `${star}是你的喜用：伴侣常是你的助力，值得在感情里多投入` : `${star}不是你的喜用：彼此保持一点独立空间，关系会更舒服`);
  return {
    tendency: themesFree(rep, s.sex).love.line,
    strengths, cautions, advice,
    basis: `感情看两处：日支“${dz}”是配偶宫，看伴侣和相处的样子；${s.sex}命传统上看${star}，命盘里${st.level}。这是传统看法，现代关系不必对号入座。`,
    periods: periods(rep, s, [st.el], (d) => heWith(d.gz[1], dz) ? "大运地支和配偶宫相合，传统上是感情容易有进展的时候"
      : chongWith(d.gz[1], dz) ? "大运地支和配偶宫相冲，生活节奏变动大，多留时间给彼此" : null),
    year: yearLine(rep, (x) => loveBy(x, s)),
  };
}

function people(rep, s) {
  const f = s.fam;
  const strengths = [], cautions = [], advice = [];
  if (f.比劫.level === "多") { strengths.push("同辈多：朋友圈热闹，做事有人帮"); cautions.push("同辈多也容易有竞争，合作前先谈好规则"); }
  else if (f.比劫.level === "无" || f.比劫.level === "少") advice.push("同辈助力不多：主动经营几段关键的关系，很值得");
  if (f.印.score) strengths.push(f.印.fav ? "印是你的喜用：多请教前辈、导师，常有意外收获" : "长辈、老师缘分不错，遇事有人可问");
  if (f.官杀.score) strengths.push("和上级、权威打交道时，靠可靠和分寸赢得信任");
  if (f.食伤.level === "多") strengths.push("食伤多：表达好、话题多，带团队、带新人顺手");
  if (s.fam.食伤.pian > s.fam.食伤.zheng && f.食伤.score >= 1) cautions.push("伤官明显：说话直，提意见时先肯定再建议，更容易被接受");
  if (s.helpers.length) strengths.push(`命盘里有${s.helpers.join("、")}：难处常有人搭把手`);
  const allSha = rep.table.flatMap((t) => t.shensha || []);
  if (allSha.includes("羊刃") || allSha.includes("魁罡")) cautions.push("性子刚：关键时刻退半步，往往赢得更多");
  if (!advice.length) advice.push("把最信任的三五个人放在心上，比认识很多人更有用");
  return {
    tendency: themesFree(rep, s.sex).people.line,
    strengths, cautions, advice,
    basis: `人际看四类十神：同类（比劫）是朋友同辈，印是长辈老师，官杀是上级，食伤是晚辈下属。你的命盘里：比劫${f.比劫.level}、印${f.印.level}、官杀${f.官杀.level}、食伤${f.食伤.level}。`,
    periods: periods(rep, s, [f.印.el, f.比劫.el]),
    year: yearLine(rep, (x) => PEOPLE_BY[x]),
  };
}

// 每 10 年的事业和感情：天干管前 5 年，地支管后 5 年。整段都在 18 岁以前的，不谈事业和感情
function stages(rep, s) {
  const dayGan = rep.table.find((t) => t.key === "day").gan;
  return rep.dayun.map((d) => {
    if (d.startAge + 9 < 18) return { ages: ages(d), gz: d.gz, now: d.isNow, career: "这段以学业和成长为主。", love: "这段以家庭和成长为主。" };
    const [g, z] = gzGods(dayGan, d.gz).map(famOf);
    const two = (by) => (g === z ? by(g) : `前 5 年${by(g)}；后 5 年${by(z)}`);
    const he = heWith(d.gz[1], s.palace.zhi) ? "。地支和配偶宫相合，感情容易有进展" : "";
    return { ages: ages(d), gz: d.gz, now: d.isNow, career: two((x) => CAREER_BY[x]) + "。", love: two((x) => loveBy(x, s)) + he + "。" };
  });
}

export function themesFull(rep, sex, chart) {
  const s = signals(rep, sex);
  const out = {
    career: career(rep, s),
    wealth: wealth(rep, s),
    love: love(rep, s),
    people: people(rep, s),
    stages: stages(rep, s),
    hourUnknown: s.hourUnknown,
  };
  // 还没成年：今年这一条换成和年龄相称的说法
  if (chart.currentYear - chart.birthYear < 18) {
    out.career.year = "现在以学业为主，先把感兴趣的方向多试一试。";
    out.wealth.year = "现在还在求学阶段，学会管好零用钱就是最好的理财。";
    out.love.year = "现在还在求学阶段，感情不急，先把自己过好。";
  }
  return out;
}
