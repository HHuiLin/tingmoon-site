const darkNow = () => (window.tmDark ? window.tmDark() : matchMedia("(prefers-color-scheme: dark)").matches);
const moSe = () => darkNow() ? "#D3CBBB" : "#3F3B36";
const MOONLIGHT = "#F4EEDD";
(() => {
  const tai = document.querySelector(".yue-wei");
  if (!tai) return;
  const jing = tanhuang.reduced();
  const gate = document.querySelector(".gate");
  const M = window.Motion;
  const { bezier, sec, velocityTracker, DRAG_SLOP } = tanhuang;
  const E_CHU = bezier("--ease-out");

  const yun = document.querySelector(".yun-tai video");
  if (yun) {
    const sheng = navigator.connection && navigator.connection.saveData;
    if (!jing && !sheng) {
      let kan = true, qi = false;
      const shouldPlay = () => kan && !document.hidden;
      const playIfShouldPlay = () => {
        if (!qi) return;
        if (shouldPlay()) { if (yun.paused) yun.play().catch(() => {}); } else yun.pause();
      };
      if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { kan = e.isIntersecting; playIfShouldPlay(); }).observe(gate);
      document.addEventListener("visibilitychange", playIfShouldPlay);
      addEventListener("pageshow", playIfShouldPlay);
      document.addEventListener("lz-huilai", playIfShouldPlay);
      yun.addEventListener("pause", () => { if (shouldPlay()) setTimeout(playIfShouldPlay, 400); });
      yun.addEventListener("canplay", playIfShouldPlay);
      ["pointerdown", "touchstart", "keydown", "scroll"].forEach(t => addEventListener(t, playIfShouldPlay, { passive: true }));
      const startLoadingAfterPage = () => { qi = true; yun.preload = "auto"; playIfShouldPlay(); };
      if (document.readyState === "complete") startLoadingAfterPage(); else addEventListener("load", startLoadingAfterPage, { once: true });
    }
  }

  const shui = (() => {
    const cv = document.querySelector(".shui");
    if (!cv) return { bo() {}, setGuang() {} };
    const g = cv.getContext("2d");
    let W = 0, H = 0, ding = 0, xian = [], tu = [0, 0], moX = 0, moR = 0, guang = 0;
    let bos = [], shang = 0, kan = true, id = 0;
    let mouseOnWater = { x: 0, y: 0, q: 0, mu: 0 };
    const GAP_BELOW_BUTTONS = 34;
    const rd = (() => { let s = 3707; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const chi = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const zi = (gate.querySelector(".acts") || gate.querySelector(".lead")).getBoundingClientRect();
      ding = Math.max(H * .73, zi.bottom - r.top + GAP_BELOW_BUTTONS);
      const n = W < 760 ? 16 : 34;
      xian = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), duan = 260 + rd() * 620, kong = 8 + rd() * 46;
        xian.push({
          t, y: ding + (H - ding + 20) * Math.pow(t, 1.65), zuo: W * .02 + rd() * W * .05, you: W * .98 + rd() * W * .02,
          p1: i * .46 + Math.sin(i * .37) * 1.2, p2: i * .83 + 2.1, fan: rd() > .5 ? 1 : -1,
          o: (.13 + .22 * t + .06 * rd()) * (.75 + .25 * (1 - t)), w: .75 + .4 * t, dash: [duan, kong, duan * .4, kong * 1.7],
        });
      }
      const ting = gate.querySelector(".ting").getBoundingClientRect();
      tu = [ting.left + ting.width * .45 - r.left, ding + 26];
      const yb = tai.querySelector(".yue").getBoundingClientRect();
      moX = yb.left + yb.width / 2 - r.left; moR = yb.width / 2;
    };
    const hua = now => {
      const miao = now / 1000, bu = W < 760 ? 12 : 9;
      g.clearRect(0, 0, W, H);
      g.strokeStyle = moSe(); g.lineCap = "round";
      bos = bos.filter(b => miao - b.t < 11);
      mouseOnWater.mu += (mouseOnWater.q - mouseOnWater.mu) * .06;
      for (const l of xian) {
        g.beginPath();
        for (let x = l.zuo; x <= l.you; x += bu) {
          const y = waveY(l, x, miao);
          if (x === l.zuo) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.lineWidth = l.w; g.globalAlpha = l.o; g.setLineDash(l.dash); g.lineDashOffset = -miao * 4.5 * l.fan;
        g.stroke();
      }
      g.globalAlpha = 1; g.setLineDash([]);
      const dark = darkNow();
      fadeEdgesAndClearUnderMoon(!dark);
      if (dark) drawMoonGlade(miao);
    };
    const waveY = (l, x, miao) => {
      const A = .8 + 8 * l.t * l.t + 2.2 * l.t, k1 = .0062 - .0024 * l.t, k2 = k1 * 2.37;
      let y = l.y + A * Math.sin(x * k1 + l.p1 + miao * .3) + A * .42 * Math.sin(x * k2 + l.p2 - miao * .19);
      for (const b of bos) y += outgoingRingLift(b, x, l, miao);
      if (mouseOnWater.mu > .01) y -= bulgeUnderMouse(x, l);
      return y;
    };
    const GLADE_LEVELS = [.2, .38, .6, .9], GLADE_STEP = 4, GLINT_THRESHOLD = .25, GLADE_FLOOR = .45;
    const drawMoonGlade = miao => {
      if (guang < .01) return;
      const paths = GLADE_LEVELS.map(() => new Path2D());
      for (const l of xian) {
        const half = moR * (.3 + 1.7 * l.t);
        for (let x = moX - half; x < moX + half; x += GLADE_STEP) {
          const glint = Math.sin(x * .09 + l.p1 * 3 + miao * 1.7) * Math.sin(x * .031 + l.p2 - miao * .9);
          if (glint < GLINT_THRESHOLD) continue;
          const nearCentre = Math.max(0, 1 - Math.abs(x - moX) / half);
          const level = Math.min(GLADE_LEVELS.length - 1, Math.floor(nearCentre * glint * GLADE_LEVELS.length * 1.4));
          const p = paths[level];
          p.moveTo(x, waveY(l, x, miao)); p.lineTo(x + GLADE_STEP * .8, waveY(l, x + GLADE_STEP * .8, miao));
        }
      }
      g.strokeStyle = MOONLIGHT; g.lineWidth = 1.1;
      const strength = GLADE_FLOOR + (1 - GLADE_FLOOR) * guang;
      paths.forEach((p, i) => { g.globalAlpha = GLADE_LEVELS[i] * strength; g.stroke(p); });
      g.globalAlpha = 1;
    };
    const outgoingRingLift = (b, x, l, miao) => {
      const te = miao - b.t, r = Math.hypot(x - b.x, (l.y - b.y) * 2.7), c = r - te * 105;
      return (3 + 11 * l.t) * Math.exp(-te / 3.4) * Math.exp(-(c * c) / 28800) * Math.sin(c * .05);
    };
    const bulgeUnderMouse = (x, l) => {
      const dx = x - mouseOnWater.x, dy = (l.y - mouseOnWater.y) * 2.7;
      return 6 * mouseOnWater.mu * Math.exp(-(dx * dx + dy * dy) / 26000);
    };
    const fadeEdgesAndClearUnderMoon = (clearUnderMoon) => {
      g.globalCompositeOperation = "destination-out";
      for (const [x0, x1] of [[0, W * .1], [W, W * .92]]) {
        const f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, "#000"); f.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = f; g.fillRect(Math.min(x0, x1), ding - 20, Math.abs(x1 - x0), H - ding + 20);
      }
      const d = g.createLinearGradient(0, H - 70, 0, H); d.addColorStop(0, "rgba(0,0,0,0)"); d.addColorStop(1, "#000");
      g.fillStyle = d; g.fillRect(0, H - 70, W, 70);
      if (!clearUnderMoon) { g.globalCompositeOperation = "source-over"; return; }
      const cy = ding + (H - ding) * .6, ry = (H - ding) * .75;
      g.save(); g.translate(moX, cy); g.scale(moR * 1.05 / ry, 1);
      const y = g.createRadialGradient(0, 0, 0, 0, 0, ry); y.addColorStop(0, "rgba(0,0,0,.9)"); y.addColorStop(.55, "rgba(0,0,0,.6)"); y.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = y; g.fillRect(-ry, -ry, ry * 2, ry * 2); g.restore();
      g.globalCompositeOperation = "source-over";
    };
    const jian = W2 => 1000 / (W2 < 760 ? 24 : 30);
    const zou = now => {
      id = 0;
      if (!kan || document.hidden) return;
      if (now - shang > jian(W)) { shang = now; hua(now); }
      id = requestAnimationFrame(zou);
    };
    const qi = () => { if (!id && kan && !document.hidden && !jing) id = requestAnimationFrame(zou); };
    chi();
    if (jing) hua(performance.now());
    if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { kan = e.isIntersecting; qi(); }).observe(cv);
    document.addEventListener("visibilitychange", qi);
    let deng; addEventListener("resize", () => { clearTimeout(deng); deng = setTimeout(() => { chi(); if (jing) hua(performance.now()); }, 160); });
    addEventListener("load", chi);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(chi);
    qi();
    const bo = (x, y) => {
      if (jing) return;
      bos.push({ x: x === undefined ? tu[0] : x, y: y === undefined ? tu[1] : y, t: performance.now() / 1000 });
      if (bos.length > 4) bos.shift();
    };
    gate.addEventListener("pointermove", ev => {
      if (ev.pointerType !== "mouse") return;
      const r = cv.getBoundingClientRect(); mouseOnWater.x = ev.clientX - r.left; mouseOnWater.y = ev.clientY - r.top;
      mouseOnWater.q = mouseOnWater.y > ding - 10 ? 1 : 0;
    }, { passive: true });
    gate.addEventListener("pointerleave", () => { mouseOnWater.q = 0; });
    document.addEventListener("lz-dian", ev => {
      const r = cv.getBoundingClientRect(), y = ev.detail.y - r.top;
      if (y > 0 && y < H) bo(ev.detail.x - r.left, Math.max(y, ding));
    });
    const setGuang = (litFraction) => { guang = litFraction; if (jing) hua(performance.now()); };
    return { bo, setGuang };
  })();
  window.shuiBo = shui.bo;
  if (!jing) setTimeout(() => shui.bo(), 1600);

  const an = tai.querySelector(".yue"), hua = an.querySelector("canvas"), ban = tai.querySelector(".yue-ban");
  const hao = tai.querySelector("output"), tiao = tai.querySelector("input"), hui = tai.querySelector(".yue-hui");
  const tui = () => { hua.remove(); an.classList.add("tui"); ban.remove(); an.disabled = true; };
  const A = window.Astronomy;
  const gl = hua.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!A || !gl) return tui();

  const VS = "attribute vec2 a; varying vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }";
  const FS = `precision highp float;
varying vec2 v;
uniform sampler2D tu; uniform mat3 M; uniform vec3 ri; uniform float dan;
void main(){
  vec2 p = (v - .5) * 2. * 1.03;
  float r = length(p);
  if (r > 1.) { gl_FragColor = vec4(0.); return; }
  vec3 n = vec3(p, sqrt(1. - r * r));
  vec3 m = M * n;
  float bai = texture2D(tu, vec2(atan(m.y, m.x) / 6.2831853 + .5, asin(clamp(m.z, -1., 1.)) / 3.1415927 + .5)).r;
  float mo = pow(max(.8 - bai, 0.), 1.45) * .24;
  float guang = smoothstep(-.03, .2, dot(n, ri));
  vec3 liang = vec3(.968, .953, .918) * exp(-(mo + pow(r, 6.) * .04) * vec3(1., .975, .93));
  vec3 an = vec3(.58, .57, .55) * (.9 + .16 * bai);
  vec3 col = mix(an, liang, guang);
  float a = mix(.3, .975, guang) * (1. - smoothstep(.992, 1., r));
  gl_FragColor = vec4(col * a, a);
}`;
  const bian = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  let uM, uRi;
  const setUpMoonGl = () => {
    const vs = bian(gl.VERTEX_SHADER, VS), fs = bian(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    const pg = gl.createProgram(); gl.attachShader(pg, vs); gl.attachShader(pg, fs); gl.linkProgram(pg);
    if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return false;
    gl.useProgram(pg);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pg, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uM = gl.getUniformLocation(pg, "M"); uRi = gl.getUniformLocation(pg, "ri");
    gl.clearColor(0, 0, 0, 0);
    gl.viewport(0, 0, hua.width, hua.height);
    return true;
  };
  if (!setUpMoonGl()) return tui();

  const jian = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dian = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cha = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const gui = a => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const v3 = o => [o.x, o.y, o.z];

  const moonOrientationAt = t => {
    const yue = v3(A.GeoVector(A.Body.Moon, t, true)), ri = v3(A.GeoVector(A.Body.Sun, t, true));
    const sz = gui(yue.map(x => -x)), bei = [0, 0, 1], k = dian(bei, sz);
    const sy = gui([-k * sz[0], -k * sz[1], 1 - k * sz[2]]), sx = cha(sy, sz);
    const zhou = A.RotationAxis(A.Body.Moon, t), e3 = v3(zhou.north);
    const jie = gui(cha(bei, e3)), w = zhou.spin * Math.PI / 180, c = Math.cos(w), s = Math.sin(w), e23 = cha(e3, jie);
    const e1 = [0, 1, 2].map(i => jie[i] * c + e23[i] * s), e2 = cha(e3, e1);
    const S = gui(jian(ri, yue));
    return {
      ji: [[dian(e1, sx), dian(e1, sy), dian(e1, sz)], [dian(e2, sx), dian(e2, sy), dian(e2, sz)], [dian(e3, sx), dian(e3, sy), dian(e3, sz)]],
      ri: [dian(S, sx), dian(S, sy), dian(S, sz)],
    };
  };

  let qiao = false, tuOk = false, heng = 0, shu = 0, cha2 = 0, dang = moonOrientationAt(new Date());
  const hua1 = () => {
    if (!tuOk || gl.isContextLost()) return;
    const c = Math.cos(heng), s = Math.sin(heng), cp = Math.cos(shu), sp = Math.sin(shu);
    const viewRotation = [[c, s * sp, -s * cp], [0, cp, sp], [s, -c * sp, c * cp]];
    const m = dang.ji.map(row => [0, 1, 2].map(j => row[0] * viewRotation[0][j] + row[1] * viewRotation[1][j] + row[2] * viewRotation[2][j]));
    gl.uniformMatrix3fv(uM, false, [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]]);
    gl.uniform3fv(uRi, dang.ri);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const deng = () => { if (!qiao) { qiao = true; requestAnimationFrame(() => { qiao = false; hua1(); }); } };

  const chiCun = () => {
    const r = an.getBoundingClientRect(), ALWAYS_2X = 2;
    const w = Math.max(2, Math.round(r.width * ALWAYS_2X));
    if (hua.width !== w) { hua.width = w; hua.height = w; gl.viewport(0, 0, w, w); deng(); }
  };
  chiCun();
  if ("ResizeObserver" in window) new ResizeObserver(chiCun).observe(an);

  const tp = new Image();
  const shangTu = () => {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    tuOk = true; hua1(); tai.classList.add("yue-dao");
  };
  tp.onload = shangTu;
  tp.onerror = tui;
  tp.src = "assets/yue/yue-mo.jpg";

  let diu = 0;
  const VISIBLE_WAIT_FOR_RESTORE_MS = 6000;
  const fallBackIfNotRestoredWhileVisible = () => {
    clearTimeout(diu);
    if (!document.hidden) diu = setTimeout(() => { if (gl.isContextLost()) tui(); }, VISIBLE_WAIT_FOR_RESTORE_MS);
  };
  hua.addEventListener("webglcontextlost", ev => { ev.preventDefault(); tuOk = false; fallBackIfNotRestoredWhileVisible(); });
  hua.addEventListener("webglcontextrestored", () => {
    clearTimeout(diu);
    if (!setUpMoonGl()) return tui();
    if (tp.complete && tp.naturalWidth) shangTu();
  });
  const redrawIfMoonLost = () => {
    if (document.hidden) return;
    if (gl.isContextLost()) { fallBackIfNotRestoredWhileVisible(); const e = gl.getExtension("WEBGL_lose_context"); if (e) e.restoreContext(); }
    else if (tuOk) deng();
  };
  document.addEventListener("visibilitychange", redrawIfMoonLost);
  addEventListener("pageshow", redrawIfMoonLost);
  document.addEventListener("lz-huilai", redrawIfMoonLost);

  const SHU = "一二三四五六七八九十";
  const nongLi = d => d === 10 ? "初十" : d === 20 ? "二十" : d === 30 ? "三十" : d < 11 ? "初" + SHU[d - 1] : d < 20 ? "十" + SHU[d - 11] : "廿" + SHU[d - 21];
  const chinaDayNumber = t => Math.floor((t.getTime() + 8 * 36e5) / 864e5);
  const newMoonsAround = [];
  {
    let q = new Date(Date.now() - 62 * 864e5);
    for (let i = 0; i < 6; i++) { const f = A.SearchMoonPhase(0, q, 40); if (!f) break; newMoonsAround.push(f.date); q = new Date(f.date.getTime() + 864e5); }
  }
  const mingZi = t => {
    const j = A.MoonPhase(t);
    return j < 8 || j >= 352 ? "新月" : j < 82 ? "蛾眉月" : j < 98 ? "上弦月" : j < 172 ? "盈凸月" : j < 188 ? "满月" : j < 262 ? "亏凸月" : j < 278 ? "下弦月" : "残月";
  };
  const shuo = (t, d) => {
    const qian = newMoonsAround.filter(s => chinaDayNumber(s) <= chinaDayNumber(t)).pop();
    const ri = qian ? nongLi(Math.min(30, chinaDayNumber(t) - chinaDayNumber(qian) + 1)) : "";
    const zhi = d === 0 ? "今夜" : d > 0 ? d + " 天后" : -d + " 天前";
    hao.textContent = zhi + " · " + (ri ? ri + " · " : "") + mingZi(t);
    shui.setGuang((1 - Math.cos(A.MoonPhase(t) * Math.PI / 180)) / 2);
  };
  shuo(new Date(), 0);
  const describeMoonForScreenReader = () => { an.setAttribute("aria-label", "月亮，" + hao.textContent + "。按左右方向键转动，回车打开月相滑杆"); };
  describeMoonForScreenReader();

  let tiaoDeng = false;
  tiao.addEventListener("input", () => {
    cha2 = +tiao.value;
    if (tiaoDeng) return;
    tiaoDeng = true;
    requestAnimationFrame(() => {
      tiaoDeng = false;
      const t = new Date(Date.now() + cha2 * 864e5);
      dang = moonOrientationAt(t); hua1(); shuo(t, cha2); describeMoonForScreenReader(); xianHui();
    });
  });

  const kai = k => {
    an.setAttribute("aria-expanded", k ? "true" : "false");
    ban.hidden = false;
    ban.classList.toggle("kai", k);
    if (M && !jing) M.animate(ban, { opacity: k ? [0, 1] : [1, 0], y: k ? [-6, 0] : [0, -4] }, { duration: sec(k ? "--dur-base" : "--dur-fast"), ease: E_CHU }).then(() => { if (!an.matches("[aria-expanded=true]")) ban.hidden = true; });
    else ban.hidden = !k;
    if (k) {
      shui.bo(an.getBoundingClientRect().left + an.offsetWidth / 2 - document.querySelector(".shui").getBoundingClientRect().left);
      requestAnimationFrame(() => {
        if (an.getAttribute("aria-expanded") !== "true") return;
        const que = Math.ceil(ban.getBoundingClientRect().bottom + 16 - innerHeight);
        if (que > 1) scrollBy({ top: que, behavior: jing ? "auto" : "smooth" });
      });
    }
  };
  const xianHui = () => { hui.hidden = !(cha2 || Math.abs(heng) > .01 || Math.abs(shu) > .01); };
  const fuYuan = () => {
    const sameAngleNearestZero = heng - Math.round(heng / (Math.PI * 2)) * Math.PI * 2;
    heng = sameAngleNearestZero;
    if (M && !jing) {
      Promise.all([
        M.animate(heng, 0, { duration: sec("--dur-slow"), ease: E_CHU, onUpdate: x => { heng = x; deng(); } }),
        M.animate(shu, 0, { duration: sec("--dur-slow"), ease: E_CHU, onUpdate: x => { shu = x; deng(); } }),
        M.animate(cha2, 0, { duration: sec("--dur-slow"), ease: E_CHU, onUpdate: x => { tiao.value = x; dang = moonOrientationAt(new Date(Date.now() + x * 864e5)); deng(); } }),
      ]).then(wan);
    } else { heng = 0; shu = 0; tiao.value = 0; dang = moonOrientationAt(new Date()); deng(); wan(); }
    cha2 = 0;
    function wan() { heng = 0; shu = 0; tiao.value = 0; dang = moonOrientationAt(new Date()); deng(); shuo(new Date(), 0); describeMoonForScreenReader(); xianHui(); }
  };
  hui.addEventListener("click", fuYuan);

  let an0 = null, yi = 0, shangX = 0, shangY = 0, shangT = 0, gua = null, zhuanX = 0;
  const suX = velocityTracker();
  const radiansPerPx = () => Math.PI / Math.max(an.offsetWidth, 1) * 1.1;
  const RELEASE_FRESH_MS = 80, FLING_MIN_PX_PER_S = 50, FLING_GLIDE_S = .26;
  an.addEventListener("pointerdown", ev => {
    if (ev.button) return;
    an.setPointerCapture(ev.pointerId);
    an0 = ev.pointerType; yi = 0; shangX = ev.clientX; shangY = ev.clientY; shangT = performance.now(); zhuanX = 0;
    suX.reset(shangT, 0);
    if (gua) { gua.stop(); gua = null; }
    an.classList.add("na");
  });
  an.addEventListener("pointermove", ev => {
    if (!an0) return;
    const dx = ev.clientX - shangX, dy = ev.clientY - shangY, now = performance.now();
    yi += Math.abs(dx) + Math.abs(dy);
    shangX = ev.clientX; shangY = ev.clientY; shangT = now;
    zhuanX += dx; suX.push(now, zhuanX);
    if (yi < DRAG_SLOP) return;
    heng += dx * radiansPerPx();
    const fingerScrollsPageInstead = !(an0 === "mouse" || an0 === "pen");
    if (!fingerScrollsPageInstead) shu = Math.max(-1.3, Math.min(1.3, shu + dy * radiansPerPx()));
    deng(); xianHui();
  });
  const fang = ev => {
    if (!an0) return;
    an0 = null; an.classList.remove("na");
    if (yi >= DRAG_SLOP) {
      an.dataset.tuo = "1";
      setTimeout(() => { delete an.dataset.tuo; }, 0);
      const v = suX.perSec();
      if (M && !jing && performance.now() - shangT < RELEASE_FRESH_MS && Math.abs(v) > FLING_MIN_PX_PER_S) {
        gua = M.animate(heng, heng + v * FLING_GLIDE_S * radiansPerPx(), { duration: sec("--dur-slower"), ease: E_CHU, onUpdate: x => { heng = x; deng(); } });
      }
    }
  };
  an.addEventListener("pointerup", fang);
  an.addEventListener("pointercancel", fang);
  an.addEventListener("click", () => { if (an.dataset.tuo) return; kai(an.getAttribute("aria-expanded") !== "true"); });
  an.addEventListener("keydown", ev => {
    const k = { ArrowLeft: -.2, ArrowRight: .2 }[ev.key];
    if (k) { ev.preventDefault(); heng += k; deng(); xianHui(); }
  });
  tai.addEventListener("keydown", ev => { if (ev.key === "Escape" && an.getAttribute("aria-expanded") === "true") { kai(false); an.focus(); } });
  document.addEventListener("click", ev => { if (an.getAttribute("aria-expanded") === "true" && !tai.contains(ev.target)) kai(false); });

  const REFRESH_MOON_MS = 18e5;
  const adjustingByHand = () => cha2 !== 0;
  setInterval(() => { if (!adjustingByHand() && !document.hidden) { dang = moonOrientationAt(new Date()); hua1(); shuo(new Date(), 0); describeMoonForScreenReader(); } }, REFRESH_MOON_MS);
})();
