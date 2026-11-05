(() => {
  const Y = window.YIYANG, { JQ, CENG, WEN } = Y;
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { xian: XIAN, pian: PIAN } = Y.dang();
  const $ = id => document.getElementById(id);

  const yuan = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* 竖排的册页（电脑上）：外框多宽，不让浏览器自己猜。
     浏览器在字体还没下载完时会把外框量成 0 宽（只剩一条边，要等很久才恢复）。这里改成：里面的字已经按栏排好了（每栏 44 像素），
     数出有几栏，外框宽度 = 栏数 × 44 + 内边距和边框，直接写死；字体到了、窗口变了、换了一篇，都重新算一遍。手机上是横排，不写。 */
  const LAN = 44;
  const fit = () => {
    const kuang = document.querySelector(".ce-kuang"), nei = document.getElementById("ce-nei");
    if (!kuang || !nei) return;
    if (!getComputedStyle(nei).writingMode.startsWith("vertical")) { kuang.style.width = ""; kuang.style.maxWidth = ""; return; }
    const lan = Math.max(1, Math.round(nei.getBoundingClientRect().width / LAN));
    const cs = getComputedStyle(kuang), extra = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((s, k) => s + parseFloat(cs[k] || 0), 0);
    kuang.style.width = (cs.boxSizing === "border-box" ? lan * LAN + extra : lan * LAN) + "px"; kuang.style.maxWidth = "100%";
  };

  /* —— 当令 · 册页：放一篇文章。默认放这个节气的；没写就放最近写好的那篇 —— */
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
    fit();
  };
  if (PIAN >= 0) fang(PIAN, false);
  else $("dangling-qu").hidden = true; // 一篇都没写的时候整块不出现
  if (document.fonts) { document.fonts.ready.then(fit); document.fonts.addEventListener("loadingdone", fit); }
  addEventListener("resize", fit);


