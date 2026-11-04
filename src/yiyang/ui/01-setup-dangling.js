(() => {
  const Y = window.YIYANG, { JQ, CENG, WEN } = Y;
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { xian: XIAN, pian: PIAN } = Y.dang();
  const $ = id => document.getElementById(id);

  const yuan = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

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
  };
  if (PIAN >= 0) fang(PIAN, false);
  else $("dangling-qu").hidden = true; // 一篇都没写的时候整块不出现

