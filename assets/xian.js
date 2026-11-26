(() => {
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cssVarOr = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const mo = () => cssVarOr("--ink-soft", "#3F3B36");

  const zhiHua = (host, chiHou) => {
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
    host.prepend(cv);
    const g = cv.getContext("2d");
    const o = { cv, g, W: 0, H: 0 };
    const chi = () => {
      const r = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      o.W = r.width; o.H = r.height; cv.width = r.width * dpr; cv.height = r.height * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      chiHou();
    };
    o.chi = chi;
    let deng; addEventListener("resize", () => { clearTimeout(deng); deng = setTimeout(chi, 160); });
    return o;
  };
  const FRAME_MS_30FPS = 32;
  const runWhileVisible = (host, hua) => {
    if (jing) return hua(0);
    let kan = false, id = 0, shang = 0;
    const zou = now => {
      id = 0;
      if (!kan || document.hidden) return;
      if (now - shang > FRAME_MS_30FPS) { shang = now; hua(now / 1000); }
      id = requestAnimationFrame(zou);
    };
    const qi = () => { if (!id && kan && !document.hidden) id = requestAnimationFrame(zou); };
    new IntersectionObserver(([e]) => { kan = e.isIntersecting; qi(); }).observe(host);
    document.addEventListener("visibilitychange", qi);
  };
  const pointerRelativeTo = host => {
    const p = { x: -1e4, y: -1e4, vx: 0, vy: 0, you: false };
    if (jing) return p;
    addEventListener("pointermove", ev => {
      const r = host.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      if (p.you) { p.vx = x - p.x; p.vy = y - p.y; }
      p.x = x; p.y = y; p.you = x > -60 && y > -60 && x < r.width + 60 && y < r.height + 60;
    }, { passive: true });
    return p;
  };
  const suiJi = zhong => () => (zhong = (zhong * 16807) % 2147483647) / 2147483647;

  const drawBambooBlind = host => {
    const rd = suiJi(9127);
    let xian = [], jian = 6.5;
    const unevenHemLength = (u) => b.H * (.66 + .16 * Math.sin(u * 3.4 + 1) + rd() * .05);
    const b = zhiHua(host, () => {
      jian = b.W < 400 ? 7.5 : 6.5;
      const n = Math.floor(b.W * .86 / jian);
      xian = [];
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        xian.push({
          x: b.W * .07 + i * jian + (rd() - .5) * 1.1, u,
          chang: unevenHemLength(u),
          o: (.2 + rd() * .2) * Math.pow(Math.sin(Math.PI * u), .55), w: .6 + rd() * .35, ph: rd() * 6.28, d: 0, v: 0,
        });
      }
      if (jing) hua(0);
    });
    const p = pointerRelativeTo(host);
    const swayAtDepth = (l, y, t) => {
      const s = y / b.H;
      return Math.pow(s, 1.5) * (Math.sin(t * .42 + l.x * .011 + l.ph * .06) * 5 + Math.sin(t * .9 + l.x * .03) * 1.4 + l.d);
    };
    const hua = t => {
      const g = b.g; g.clearRect(0, 0, b.W, b.H); g.strokeStyle = mo(); g.lineCap = "round";
      for (const l of xian) {
        if (p.you) {
          const dx = l.x - p.x, q = Math.exp(-(dx * dx) / 1600) * Math.min(1, Math.max(0, 1 - (p.y - l.chang) / 60));
          l.v += p.vx * .018 * q;
        }
        l.v += -l.d * .018; l.v *= .95; l.d += l.v;
        g.beginPath(); g.moveTo(l.x, 0);
        for (let y = 14; y <= l.chang; y += 14) g.lineTo(l.x + swayAtDepth(l, y, t), y);
        g.globalAlpha = l.o; g.lineWidth = l.w; g.stroke();
      }
      p.vx *= .8;
      drawCords(g, t);
      g.globalAlpha = 1;
      fadeTopAndBottomIntoPaper(g);
    };
    const drawCords = (g, t) => {
      for (const v of [.2, .5]) {
        g.beginPath();
        xian.forEach((l, i) => { const y = b.H * v + Math.sin(l.u * 3) * 3, x = l.x + swayAtDepth(l, y, t); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        g.globalAlpha = .2; g.lineWidth = .7; g.stroke();
      }
    };
    const fadeTopAndBottomIntoPaper = (g) => {
      g.globalCompositeOperation = "destination-out";
      const f = g.createLinearGradient(0, b.H * .5, 0, b.H * .86); f.addColorStop(0, "rgba(0,0,0,0)"); f.addColorStop(1, "#000");
      g.fillStyle = f; g.fillRect(0, b.H * .5, b.W, b.H * .5);
      const d = g.createLinearGradient(0, 0, 0, 40); d.addColorStop(0, "#000"); d.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = d; g.fillRect(0, 0, b.W, 40);
      g.globalCompositeOperation = "source-over";
    };
    b.chi(); runWhileVisible(host, hua);
  };

  const drawIncense = host => {
    const rd = suiJi(5413);
    const lu = [];
    for (let i = 0; i < 7; i++) lu.push({ i: i - 3, ph: rd() * 6.28, o: .22 + rd() * .24, w: .6 + rd() * .5, su: .85 + rd() * .3 });
    const b = zhiHua(host, () => { if (jing) hua(5); });
    const p = pointerRelativeTo(host);
    let feng = 0, fv = 0;
    const hua = t => {
      const g = b.g, bx = b.W * .62, by = b.H * .93, chang = b.H * .86;
      g.clearRect(0, 0, b.W, b.H); g.strokeStyle = mo(); g.lineCap = "round"; g.lineJoin = "round";
      if (p.you) fv += p.vx * .0028;
      p.vx *= .8; fv += -feng * .012; fv *= .94; feng += fv;
      for (const l of lu) drawSmokeStrand(g, l, t, bx, by, chang);
      drawEmber(g, t, bx, by);
      g.globalAlpha = 1;
    };
    const drawSmokeStrand = (g, l, t, bx, by, chang) => {
      let qx = bx, qy = by;
      for (let k = 1; k <= 64; k++) {
        const s = k / 64, A = 2 + 46 * Math.pow(s, 1.7), tt = t * l.su;
        const x = bx + A * (Math.sin(s * 5.2 - tt * .42 + l.ph * .22) + .5 * Math.sin(s * 11.5 - tt * .66 + l.ph))
          + l.i * 9 * Math.pow(s, 1.5) * (1 + .4 * Math.sin(tt * .3 + l.ph)) + feng * 90 * s * s;
        const y = by - s * chang;
        g.beginPath(); g.moveTo(qx, qy); g.lineTo(x, y);
        g.globalAlpha = l.o * Math.min(1, s * 9) * Math.pow(1 - s, 1.25);
        g.lineWidth = l.w * (1 + s * .7); g.stroke();
        qx = x; qy = y;
      }
    };
    const drawEmber = (g, t, bx, by) => {
      g.globalAlpha = .62 + Math.sin(t * .8) * .22; g.fillStyle = cssVarOr("--zhu", "#A8453A");
      g.beginPath(); g.arc(bx, by, 1.8, 0, 6.2832); g.fill();
    };
    b.chi(); runWhileVisible(host, hua);
  };

  document.querySelectorAll(".lian").forEach(drawBambooBlind);
  document.querySelectorAll(".xiang").forEach(drawIncense);
})();
