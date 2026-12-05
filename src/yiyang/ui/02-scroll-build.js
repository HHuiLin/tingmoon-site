  const C = { 天: "var(--tian)", 心: "var(--xin)", 身: "var(--shen)" };
  const JI = [["春", "#C9D6C1"], ["夏", "#E3D3B0"], ["秋", "#E2CFB8"], ["冬", "#CBD3DA"]];
  const juan = $("juan"), zhi = $("juan-zhi"), nei = $("juan-nei"), ka = $("jq-ka"), sheng = $("sheng");
  const anniu = [];
  JI.forEach(([jm, se], k) => {
    const ji = yuan("div", "ji"); ji.style.setProperty("--se", se);
    ji.append(Object.assign(yuan("span", "ji-ming", jm), { ariaHidden: "true" }));
    for (let i = k * 6; i < k * 6 + 6; i++) {
      const [m, ct] = JQ[i], xie = !!WEN[m];
      const b = yuan("button", "jq" + (xie ? " xie" : "") + (i === XIAN ? " jin" : ""));
      b.type = "button"; b.style.setProperty("--c", C[CENG[ct]]);
      b.setAttribute("aria-label", `${m}，${CENG[ct]} · ${ct}${i === XIAN ? "，现在" : ""}${xie ? "，已写" : ""}`);
      if (i === XIAN) b.append(Object.assign(yuan("em", "jq-yin", "今"), { ariaHidden: "true" }));
      b.append(yuan("i"), yuan("span", null, m));
      b.addEventListener("click", () => { if (!zhi.dataset.tuoGuo) xuan(i); });
      ji.append(b); anniu[i] = b;
    }
    nei.append(ji);
  });
  let xuanI = XIAN, shanXuan = () => {};
  const xuan = i => {
    xuanI = i;
    const [m, ct, ju, chu, ti] = JQ[i], xie = !!WEN[m];
    ka.style.setProperty("--c", C[CENG[ct]]);
    const ming = yuan("p", "ming", m); ming.append(yuan("small", null, `${CENG[ct]} · ${ct}`));
    const p = yuan("p", "ju", ju); p.append(yuan("cite", null, chu));
    ka.replaceChildren(ming, p, yuan("p", "ti", xie ? `已写 ·《${ti}》` : `还没写 · 暂定《${ti}》`));
    const xia = yuan("div", "jq-xia");
    if (xie) {
      const b = yuan("button", "du"); b.type = "button"; b.innerHTML = "读这一篇 <i>→</i>";
      b.addEventListener("click", () => { fang(i, true); $("dangling-qu").scrollIntoView({ block: "start" }); });
      xia.append(b);
    }
    const prevNextOnMobile = yuan("div", "jq-lian");
    const lj = (k, zuo) => { const b = yuan("button", null, zuo ? `‹ ${JQ[k][0]}` : `${JQ[k][0]} ›`); b.type = "button"; b.addEventListener("click", () => xuan(k)); return b; };
    if (i > 0) prevNextOnMobile.append(lj(i - 1, true));
    if (i < 23) prevNextOnMobile.append(lj(i + 1, false));
    xia.append(prevNextOnMobile); ka.append(xia);
    anniu.forEach((x, k) => { x.classList.toggle("xuan", k === i); x.setAttribute("aria-pressed", k === i); });
    shanXuan(i);
    if (!jing && ka.dataset.zai) ka.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: tanhuang.ms("--dur-unfold"), easing: tanhuang.css("--ease-out") });
    ka.dataset.zai = "1";
  };
  xuan(XIAN);

