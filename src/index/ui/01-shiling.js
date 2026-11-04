(() => {
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* 时令：按今天的节气，写一句“这几天听什么”；点开能看三候和下一个节气。
     节气日期读 assets/jieqi.js（数据由八字站的精确引擎算好，见 tools/make-jieqi.mjs），这里不自己算。
     每项：名字、公式常数、这几天听什么、三候（《逸周书·时训解》的七十二候）、这几天开什么声音 */
  const JIEQI = [
    ["小寒", "听炉火噼啪", "雁北乡|鹊始巢|雉始雊", "huo"], ["大寒", "听冰封的河", "鸡始乳|征鸟厉疾|水泽腹坚", "huo"],
    ["立春", "听冰下有水", "东风解冻|蛰虫始振|鱼陟负冰", "feng"], ["雨水", "听雨落进泥里", "獭祭鱼|候雁北|草木萌动", "yu"],
    ["惊蛰", "听第一声雷", "桃始华|仓庚鸣|鹰化为鸠", "yu"], ["春分", "听风换了方向", "玄鸟至|雷乃发声|始电", "yu"],
    ["清明", "听细雨打新叶", "桐始华|田鼠化为鴽|虹始见", "yu"], ["谷雨", "听雨催着种子", "萍始生|鸣鸠拂其羽|戴胜降于桑", "yu"],
    ["立夏", "听树叶变厚", "蝼蝈鸣|蚯蚓出|王瓜生", "yu"], ["小满", "听麦穗慢慢饱", "苦菜秀|靡草死|麦秋至", "yu"],
    ["芒种", "听田里的忙", "螳螂生|鵙始鸣|反舌无声", "yu"], ["夏至", "听最长的一天", "鹿角解|蜩始鸣|半夏生", "lei"],
    ["小暑", "听热风过巷", "温风至|蟋蟀居壁|鹰始挚", "lei"], ["大暑", "听午后一场雷雨", "腐草为萤|土润溽暑|大雨时行", "lei"],
    ["立秋", "听第一阵凉风", "凉风至|白露降|寒蝉鸣", "feng"], ["处暑", "听暑气退去", "鹰乃祭鸟|天地始肃|禾乃登", "feng"],
    ["白露", "听露水落草尖", "鸿雁来|玄鸟归|群鸟养羞", "feng"], ["秋分", "听秋声各半", "雷始收声|蛰虫坯户|水始涸", "feng"],
    ["寒露", "听夜里变凉", "鸿雁来宾|雀入大水为蛤|菊有黄华", "feng"], ["霜降", "听霜落在瓦上", "豺乃祭兽|草木黄落|蛰虫咸俯", "feng"],
    ["立冬", "听万物收起来", "水始冰|地始冻|雉入大水为蜃", "huo"], ["小雪", "听雪还没落", "虹藏不见|天气上升地气下降|闭塞而成冬", "huo"],
    ["大雪", "听雪压竹枝", "鹖鴠不鸣|虎始交|荔挺出", "huo"], ["冬至", "听最长的一夜", "蚯蚓结|麋角解|水泉动", "huo"],
  ];
  /* 节气日期、今日干支：都从 assets/jieqi.js 取（数据由八字站的精确引擎算好，见 tools/make-jieqi.mjs），这里不再自己算 */
  const jin = new Date(); jin.setHours(0, 0, 0, 0);
  const [ji, kai] = Jieqi.dang(jin);
  const di = Math.round((jin - kai) / 864e5) + 1;
  const [xiaJi, xiaRi] = Jieqi.xia(jin);
  const shengYu = Math.round((xiaRi - jin) / 864e5);
  const hou = Math.min(2, Math.floor((di - 1) / 5));
  const ganzhi = Jieqi.ganzhi(jin);
  const shiling = document.getElementById("shiling"), ka = document.getElementById("jieqi-ka");
  const sanDian = [0, 1, 2].map(k => `<u${k === hou ? ' class="xian"' : ""}></u>`).join("");
  shiling.innerHTML = `<b>${JIEQI[ji][0]}</b><i></i><span>${JIEQI[ji][1]}</span><em class="chip"><em class="sandian">${sanDian}</em><small>三候</small><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></em>`;
  shiling.setAttribute("aria-label", `${JIEQI[ji][0]}，${JIEQI[ji][1]}。展开看三候`);
  shiling.title = "这个节气的三候";
