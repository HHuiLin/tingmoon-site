  const noteWhatsNewSinceLastVisit = async () => {
    const ri = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const jinRi = ri(jin);
    let shang = null;
    try { shang = localStorage.getItem("tingmoon:lai"); localStorage.setItem("tingmoon:lai", jinRi); } catch (e) { return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(shang || "") || shang >= jinRi) return;
    let xin = [];
    try {
      const r = await fetch("assets/gengxin.json");
      if (r.ok) xin = ((await r.json()).xin || []).filter(x => x && x.ri > shang && x.ri <= jinRi && x.wen);
    } catch (e) { return; }
    if (!xin.length) return;
    const [y, m, d] = shang.split("-").map(Number), na = new Date(y, m - 1, d);
    const shangJi = Jieqi.dang(na)[0];
    const tian = Math.round((jin - na) / 864e5);
    const shi = shangJi === ji ? `${tian} 天前` : JIEQI[shangJi][0];
    const p = document.getElementById("huilai"), di = xin[0];
    p.textContent = `你上次来是${shi}，这之后添了 ${xin.length} 样：`;
    const a = Object.assign(document.createElement("a"), { href: /^[a-z0-9._#/-]+$/i.test(di.dizhi || "") ? di.dizhi : "#zhaojian", textContent: di.wen + (xin.length > 1 ? " 等" : "") + " →" });
    p.append(a);
    p.hidden = false;
  };
  noteWhatsNewSinceLastVisit();

  window.tmYiBu("0px 0px -12% 0px");

