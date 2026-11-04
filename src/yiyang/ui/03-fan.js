  /* —— 手机：折扇。二十四片扇叶，立春在右、大寒在左；左右滑、点扇叶都能换节气 —— */
  {
    const NS = "http://www.w3.org/2000/svg", PX = 187.5, PY = 200, R0 = 50, R1 = 168, BU = 7.5, RAD = Math.PI / 180;
    const dian = (a, r) => [PX + r * Math.cos(a * RAD), PY - r * Math.sin(a * RAD)];
    const f = n => n.toFixed(2);
    const sv = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
    // 一片扇形：从角度 a1 到 a2（逆时针），内外半径 r0、r1
    const wedge = (a1, a2, r0, r1) => {
      const [x1, y1] = dian(a1, r0), [x2, y2] = dian(a1, r1), [x3, y3] = dian(a2, r1), [x4, y4] = dian(a2, r0);
      return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r1} ${r1} 0 0 0 ${f(x3)} ${f(y3)}L${f(x4)} ${f(y4)}A${r0} ${r0} 0 0 1 ${f(x1)} ${f(y1)}Z`;
    };
    const SHAN_SE = ["#D3DEC4", "#E9D8AE", "#E6D0B2", "#CCD4D9"]; // 春夏秋冬的纸色
    const shan = $("shan"), qun = $("shan-qun");
    $("shan-clip-d").setAttribute("d", wedge(0, 180, R0 - 2, R1));
    const ye = [];
    for (let i = 0; i < 24; i++) {
      const [m, ct] = JQ[i], xie = !!WEN[m], th = BU / 2 + BU * i, a1 = th - BU / 2 - .3, a2 = th + BU / 2 + .3;
      const kai = sv("g", { class: "shan-kai" }, qun);
      kai.style.setProperty("--cl", BU * i + "deg"); kai.style.setProperty("--i", i);
      const g = sv("g", { class: "shan-ye" + (i === XIAN ? " jin" : ""), role: "button", tabindex: "0", "data-i": i,
        "aria-label": `${m}，${CENG[ct]} · ${ct}${i === XIAN ? "，现在" : ""}${xie ? "，已写" : ""}` }, kai);
      g.style.setProperty("--dx", f(Math.cos(th * RAD) * 5) + "px"); g.style.setProperty("--dy", f(-Math.sin(th * RAD) * 5) + "px");
      g.style.setProperty("--c", C[CENG[ct]]);
      sv("path", { d: wedge(a1, a2, R0, R1), fill: SHAN_SE[i / 6 | 0] }, g);                   // 纸色
      sv("path", { d: wedge(a1, th, R0, R1), fill: "rgba(70,48,24,.075)" }, g);                // 褶皱：一半暗
      sv("path", { d: wedge(th, a2, R0, R1), fill: "rgba(255,252,243,.30)" }, g);              // 褶皱：一半亮
      sv("path", { d: wedge(a1, a2, R0, R1), fill: "url(#shan-hui)" }, g);                     // 近轴压暗、边缘提亮
      sv("path", { class: "shan-liang", d: wedge(a1, a2, R0, R1), fill: "rgba(255,253,247,.5)" }, g);
      sv("path", { class: "shan-bian", d: wedge(a1 + .3, a2 - .3, R0, R1), fill: "none" }, g);
      const [gx1, gy1] = dian(a2 - .3, R0 + 2), [gx2, gy2] = dian(a2 - .3, R1 - 1), [hx, hy] = dian(a2 - .3, 6);
      sv("line", { class: "shan-gu", x1: f(gx1), y1: f(gy1), x2: f(gx2), y2: f(gy2) }, g);   // 扇骨
      sv("line", { class: "shan-gen", x1: f(hx), y1: f(hy), x2: f(gx1), y2: f(gy1) }, g);    // 骨根（纸以下露出来的一截）
      [[m[0], 148], [m[1], 129]].forEach(([ch, r]) => {
        const [cx, cy] = dian(th, r);
        sv("text", { x: f(cx), y: f(cy), transform: `rotate(${f(90 - th)} ${f(cx)} ${f(cy)})`, "text-anchor": "middle", "dominant-baseline": "central" }, g).textContent = ch;
      });
      if (xie) { const [dx, dy] = dian(th, 109); sv("circle", { class: "shan-dian", cx: f(dx), cy: f(dy), r: 2.2 }, g); }
      if (i === XIAN) {
        const [sx, sy] = dian(th, R1 + 13);
        const yin = sv("g", { class: "shan-yin", transform: `translate(${f(sx)} ${f(sy)}) rotate(-4)` }, g);
        sv("rect", { x: -11, y: -11, width: 22, height: 22, rx: 2 }, yin);
        sv("text", { x: 0, y: 1 }, yin).textContent = "今";
      }
      ye.push(g);
    }
    // 春夏秋冬：每六片的正中，一个淡淡的大字
    const ji = $("shan-ji");
    ["春", "夏", "秋", "冬"].forEach((z, k) => {
      const th = BU / 2 + BU * (k * 6 + 2.5), [cx, cy] = dian(th, 89);
      const t = sv("text", { x: f(cx), y: f(cy), opacity: ".42", transform: `rotate(${f(90 - th)} ${f(cx)} ${f(cy)})` }, ji); t.textContent = z;
    });
    shanXuan = i => ye.forEach((g, k) => { g.classList.toggle("xuan", k === i); g.setAttribute("aria-pressed", k === i); });
    shanXuan(xuanI);

    // 点扇叶选节气；按住左右拖，每拖一小段换一个（往左拖 = 往后，往立春的反方向、大寒那边走）
    let pa = null;
    shan.addEventListener("pointerdown", ev => { pa = { x: ev.clientX, i: xuanI, dong: false, el: ev.target.closest(".shan-ye") }; });
    shan.addEventListener("pointermove", ev => {
      if (!pa) return;
      const dx = ev.clientX - pa.x;
      if (!pa.dong && Math.abs(dx) > 8) { pa.dong = true; try { shan.setPointerCapture(ev.pointerId); } catch (e) {} }
      if (pa.dong) { const n = Math.max(0, Math.min(23, pa.i + Math.round(-dx / 20))); if (n !== xuanI) xuan(n); }
    });
    const song = () => { if (!pa) return; if (!pa.dong && pa.el) xuan(+pa.el.dataset.i); pa = null; };
    shan.addEventListener("pointerup", song); shan.addEventListener("pointercancel", () => { pa = null; });
    shan.addEventListener("keydown", ev => {
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); const n = Math.max(0, Math.min(23, xuanI + (ev.key === "ArrowLeft" ? 1 : -1))); xuan(n); ye[n].focus(); }
      else if ((ev.key === "Enter" || ev.key === " ") && ev.target.dataset && ev.target.dataset.i) { ev.preventDefault(); xuan(+ev.target.dataset.i); }
    });
    // 滑到折扇时，二十四片从合拢展开
    if (jing || !("IntersectionObserver" in window)) shan.classList.add("kai");
    else {
      const kan2 = new IntersectionObserver(([e]) => { if (e.isIntersecting) { kan2.disconnect(); shan.classList.add("kai"); } }, { rootMargin: "0px 0px -15% 0px" });
      kan2.observe(shan);
    }
  }

