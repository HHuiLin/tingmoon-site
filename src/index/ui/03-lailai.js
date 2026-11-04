  /* 上次来过：记下这次来的日子（只存在访客自己的浏览器里）；再来时，如果这之后网站添了东西，按钮下面淡淡说一句 */
  (async () => {
    const ri = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const jinRi = ri(jin);
    let shang = null;
    try { shang = localStorage.getItem("tingmoon:lai"); localStorage.setItem("tingmoon:lai", jinRi); } catch (e) { return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(shang || "") || shang >= jinRi) return;
    let xin = [];
    try {
      const r = await fetch("assets/gengxin.json");
      if (r.ok) xin = ((await r.json()).xin || []).filter(x => x && x.ri > shang && x.ri <= jinRi && x.wen);
    } catch (e) { return; } // 取不到就什么都不说，不打扰
    if (!xin.length) return;
    // 上次来是哪个节气；还在同一个节气就说几天前
    const [y, m, d] = shang.split("-").map(Number), na = new Date(y, m - 1, d);
    const shangJi = Jieqi.dang(na)[0];
    const tian = Math.round((jin - na) / 864e5);
    const shi = shangJi === ji ? `${tian} 天前` : JIEQI[shangJi][0];
    const p = document.getElementById("huilai"), di = xin[0];
    p.textContent = `你上次来是${shi}，这之后添了 ${xin.length} 样：`;
    const a = Object.assign(document.createElement("a"), { href: /^[a-z0-9._#/-]+$/i.test(di.dizhi || "") ? di.dizhi : "#zhaojian", textContent: di.wen + (xin.length > 1 ? " 等" : "") + " →" });
    p.append(a);
    p.hidden = false;
  })();

  /* 移步换景：滑到哪间屋，哪间屋才浮现（assets/yibu.js） */
  window.tmYiBu("0px 0px -12% 0px");

