  /* 节气日历：电脑上用“订阅”（以后自动更新）。
     iPhone 用普通链接直接打开日历文件，Safari 会弹“添加到日历”（订阅链接在部分 iPhone 上会变成下载）。
     安卓不能一点就加进日历：点了先弹说明，由人决定要不要下载。本机预览没有 https，也走普通链接 */
  const UA = navigator.userAgent, anZhuo = /Android/i.test(UA);
  const pingGuo = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const riLi = anZhuo || pingGuo || location.protocol !== "https:"
    ? { href: "jieqi.ics", an: anZhuo }
    : { href: `webcal://${location.host}/jieqi.ics`, an: false };
  ka.innerHTML = `<div>
    <ol class="ka-hou" title="一个节气十五天左右，古人再分成三候，每候五天，各记一种天地间的变化">${JIEQI[ji][2].split("|").map((h, k) =>
      `<li${k === hou ? ' class="xian" aria-current="true"' : ""}><em>${["初候", "二候", "三候"][k]}</em>${h}</li>`).join("")}</ol>
    <p class="ka-xia">第 ${di} 天 · 今天是${ganzhi}日 · 离<b>${JIEQI[xiaJi][0]}</b>还有 ${shengYu} 天<span class="bu">（${xiaRi.getMonth() + 1} 月 ${xiaRi.getDate()} 日）</span></p>
    <a class="ka-qu" href="https://bazi.tingmoon.com">${ganzhi}日对你是什么样的一天？去测八字看看 <i>→</i></a>
    <a class="ka-qu ka-rili" href="${riLi.href}" data-lz="zhi" title="每个节气当天早上 8 点，日历提醒一次">把节气加进日历 <i>→</i></a>
  </div>`;
  let zhanKai = false;
  const kaiKa = zhang => {
    zhanKai = zhang; shiling.setAttribute("aria-expanded", zhang);
    ka.classList.toggle("kai", zhang); ka.inert = !zhang; ka.setAttribute("aria-hidden", !zhang);
  };
  kaiKa(false);
  if (riLi.an) { // 安卓：先说清楚会发生什么，再让人决定要不要下载
    const rl = ka.querySelector(".ka-rili"), bi = document.createElement("p");
    bi.className = "ka-bi"; bi.hidden = true;
    bi.innerHTML = '安卓手机不能一点就加进日历：要先下载一个日历文件，再点开它、选“日历”导入。<a href="jieqi.ics" download>下载日历文件</a><button type="button">先不了</button>';
    rl.after(bi);
    rl.addEventListener("click", ev => { ev.preventDefault(); bi.hidden = !bi.hidden; });
    bi.querySelector("button").addEventListener("click", () => { bi.hidden = true; rl.focus(); });
  }
  shiling.addEventListener("click", ev => { ev.stopPropagation(); kaiKa(!zhanKai); });
  document.addEventListener("click", ev => { if (zhanKai && !ka.contains(ev.target)) kaiKa(false); });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && zhanKai) { kaiKa(false); shiling.focus(); } });

  /* 颐养卡：跟着节气换。这个节气写好了就放这一篇；还没写就预告这一篇，提一句最近写好的 */
  if (window.YIYANG) {
    const Y = window.YIYANG, { xian, pian } = Y.dang(jin), [m, , ju, chu, ti] = Y.JQ[xian];
    const tag = document.getElementById("my-tag"), h = document.getElementById("my-ti"), p = document.getElementById("my-ju"), go = document.getElementById("my-go");
    tag.textContent = `当令 · ${m}`;
    h.textContent = ti;
    if (Y.WEN[m]) {
      p.replaceChildren(Y.WEN[m].ju.replace(/^.*……/, ""), Object.assign(document.createElement("cite"), { textContent: Y.WEN[m].chu }));
      go.firstChild.textContent = "读这一篇 ";
    } else {
      p.textContent = pian >= 0 ? `这一篇还在写，先读《${Y.JQ[pian][4]}》` : "这一篇还在写";
      go.firstChild.textContent = "去颐养看看 ";
    }
    // 右上角那段节气圈：24 个点，三层三种淡彩，朱点是现在
    const lun = document.getElementById("men-lun"), ns = "http://www.w3.org/2000/svg", SE = { 天: "var(--yiyang)", 心: "#6E7A6A", 身: "var(--shufang)" };
    const yuan = (a, cls) => { const c = document.createElementNS(ns, "circle"); for (const k in a) c.setAttribute(k, a[k]); if (cls) c.setAttribute("class", cls); return c; };
    lun.append(yuan({ r: 92, fill: "none", stroke: "currentColor", "stroke-opacity": .12 }));
    Y.JQ.forEach(([mm, ct], i) => {
      const a = (i - xian) * 15 * Math.PI / 180 + Math.PI * .75, x = Math.cos(a) * 92, y = Math.sin(a) * 92;
      if (i === xian) lun.append(yuan({ cx: x, cy: y, r: 5, fill: "#A8453A", opacity: .5 }, "hx"));
      const c = yuan({ cx: x, cy: y, r: i === xian ? 4.5 : 3, opacity: i === xian ? 1 : Y.WEN[mm] ? .9 : .45 });
      c.style.fill = i === xian ? "#A8453A" : SE[Y.CENG[ct]];
      lun.append(c);
    });
  }

