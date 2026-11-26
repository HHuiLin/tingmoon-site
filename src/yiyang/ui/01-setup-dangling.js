(() => {
  const Y = window.YIYANG, { JQ, CENG, WEN } = Y;
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { xian: XIAN, pian: PIAN } = Y.dang();
  const $ = id => document.getElementById(id);

  const yuan = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  const COLUMN_PX = 44;
  const pinFrameWidthToColumns = () => {
    const kuang = document.querySelector(".ce-kuang"), nei = document.getElementById("ce-nei");
    if (!kuang || !nei) return;
    if (!getComputedStyle(nei).writingMode.startsWith("vertical")) { kuang.style.width = ""; kuang.style.maxWidth = ""; return; }
    const lan = Math.max(1, Math.round(nei.getBoundingClientRect().width / COLUMN_PX));
    const cs = getComputedStyle(kuang), extra = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((s, k) => s + parseFloat(cs[k] || 0), 0);
    kuang.style.width = (cs.boxSizing === "border-box" ? lan * COLUMN_PX + extra : lan * COLUMN_PX) + "px"; kuang.style.maxWidth = "100%";
  };

  const fang = (i, huan) => {
    const [m, ct, , , ti] = JQ[i], w = WEN[m];
    if (!w) return;
    const kou = yuan("div", "ce-kou"); kou.append(yuan("i"), `颐养 · ${m}`, yuan("i"));
    const duan = (biao, text, cls) => { const p = yuan("p", cls); if (biao) p.append(yuan("small", null, biao)); p.append(text); return p; };
    $("ce-nei").replaceChildren(
      yuan("p", "ti", ti),
      yuan("p", "xiao", `${m} · ${CENG[ct]} · ${ct}`),
      yuan("p", "ju", w.ju),
      yuan("p", "chu", `——${w.chu}`),
      kou,
      duan("白话", w.baihua),
      ...w.daoli.map((t, k) => duan(k ? "" : "古人为什么这么说", t)),
      duan("今天能做的一件小事", w.xiaoshi, "shi"),
      yuan("p", "ti2", "这是古人的看法，身体不舒服先去看医生"),
    );
    $("ce-ye").setAttribute("aria-label", `${m}，${ti}`);
    $("dl-sub").textContent = i === XIAN ? `现在是${JQ[XIAN][0]}，读这一篇`
      : huan ? `${m}的一篇`
      : `现在是${JQ[XIAN][0]}，这一篇还在写，先读${m}`;
    if (huan && !jing) { const a = $("ce-ye"); a.classList.remove("huan"); void a.offsetWidth; a.classList.add("huan"); }
    pinFrameWidthToColumns();
  };
  if (PIAN >= 0) fang(PIAN, false);
  else $("dangling-qu").hidden = true;
  if (document.fonts) { document.fonts.ready.then(pinFrameWidthToColumns); document.fonts.addEventListener("loadingdone", pinFrameWidthToColumns); }
  addEventListener("resize", pinFrameWidthToColumns);


