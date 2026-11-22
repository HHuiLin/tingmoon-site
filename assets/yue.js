/* 烘云托月：首页第一屏。云是一段循环视频（assets/yue/yun.mp4，本机渲染好的），月亮和水纹是现场算、现场画的。
   - 月亮：用天文算法算此刻太阳、地球、月亮的位置，所以圆缺和朝向都是真的；月面取自 NASA，转成了淡墨
   - 拖动月亮：转一转，看平时看不见的背面。点一下：打开滑杆，看前后半个月的圆缺。“回到今夜”复原
   - 水纹：只有细线。“听”的声波、在空白处点一下，都会在水里荡开；鼠标靠近，水微微起伏
   省电：不在屏幕里、页面切走时不动；月亮只在变化时才重画。减少动画：云停成一张图，水纹画一帧不动，月亮还能调。
   浏览器不支持：退回一个纸白的圆，不空着 */
const moSe = () => (window.tmDark ? window.tmDark() : matchMedia("(prefers-color-scheme: dark)").matches) ? "#D3CBBB" : "#3F3B36";
(() => {
  const tai = document.querySelector(".yue-wei");
  if (!tai) return;
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gate = document.querySelector(".gate");
  const M = window.Motion;
  const CHU = [.16, 1, .3, 1]; // 和 --e-chu 同一条缓动

  /* —— 云：看得见才播；省流量模式和减少动画就停在第一帧 ——
     页面全部加载完才开始取视频，不和字体、图片同时占用网络。从别的页“后退”回来时浏览器会把视频停住且不再自己播，
     所以回来时、第一次碰屏幕时、被系统停住时，都再催它播一次（省电模式下手机会拒绝自动播放） */
  const yun = document.querySelector(".yun-tai video");
  if (yun) {
    const sheng = navigator.connection && navigator.connection.saveData;
    if (!jing && !sheng) {
      let kan = true, qi = false;
      const bo = () => {
        if (!qi) return;
        if (kan && !document.hidden) { if (yun.paused) yun.play().catch(() => {}); } else yun.pause();
      };
      if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { kan = e.isIntersecting; bo(); }).observe(gate);
      document.addEventListener("visibilitychange", bo);
      addEventListener("pageshow", bo);
      document.addEventListener("lz-huilai", bo);
      yun.addEventListener("pause", () => { if (kan && !document.hidden) setTimeout(bo, 400); }); // 被系统停住了
      yun.addEventListener("canplay", bo);
      ["pointerdown", "touchstart", "keydown", "scroll"].forEach(t => addEventListener(t, bo, { passive: true }));
      const kaiShi = () => { qi = true; yun.preload = "auto"; bo(); };
      if (document.readyState === "complete") kaiShi(); else addEventListener("load", kaiShi, { once: true });
    }
  }

  /* —— 水纹 —— */
  const shui = (() => {
    const cv = document.querySelector(".shui");
    if (!cv) return { bo() {} };
    const g = cv.getContext("2d");
    let W = 0, H = 0, ding = 0, xian = [], tu = [0, 0], moX = 0, moR = 0;
    let bos = [], shang = 0, kan = true, id = 0;
    let shu = { x: 0, y: 0, q: 0, mu: 0 }; // 鼠标在水面上的位置和起伏程度
    const rd = (() => { let s = 3707; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const chi = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const zi = (gate.querySelector(".acts") || gate.querySelector(".lead")).getBoundingClientRect();
      ding = Math.max(H * .73, zi.bottom - r.top + 34); // 水面不压到按钮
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
      shu.mu += (shu.q - shu.mu) * .06;
      for (const l of xian) {
        const A = .8 + 8 * l.t * l.t + 2.2 * l.t, k1 = .0062 - .0024 * l.t, k2 = k1 * 2.37;
        g.beginPath();
        for (let x = l.zuo; x <= l.you; x += bu) {
          let y = l.y + A * Math.sin(x * k1 + l.p1 + miao * .3) + A * .42 * Math.sin(x * k2 + l.p2 - miao * .19);
          for (const b of bos) { // 一圈声波往外走，走远了就散了
            const te = miao - b.t, r = Math.hypot(x - b.x, (l.y - b.y) * 2.7), c = r - te * 105;
            y += (3 + 11 * l.t) * Math.exp(-te / 3.4) * Math.exp(-(c * c) / 28800) * Math.sin(c * .05);
          }
          if (shu.mu > .01) { // 鼠标底下的水轻轻隆起
            const dx = x - shu.x, dy = (l.y - shu.y) * 2.7;
            y -= 6 * shu.mu * Math.exp(-(dx * dx + dy * dy) / 26000);
          }
          if (x === l.zuo) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.lineWidth = l.w; g.globalAlpha = l.o; g.setLineDash(l.dash); g.lineDashOffset = -miao * 4.5 * l.fan;
        g.stroke();
      }
      g.globalAlpha = 1; g.setLineDash([]);
      // 左右、底边淡出，月亮正下方让出一道亮
      g.globalCompositeOperation = "destination-out";
      for (const [x0, x1] of [[0, W * .1], [W, W * .92]]) {
        const f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, "#000"); f.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = f; g.fillRect(Math.min(x0, x1), ding - 20, Math.abs(x1 - x0), H - ding + 20);
      }
      const d = g.createLinearGradient(0, H - 70, 0, H); d.addColorStop(0, "rgba(0,0,0,0)"); d.addColorStop(1, "#000");
      g.fillStyle = d; g.fillRect(0, H - 70, W, 70);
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
      const r = cv.getBoundingClientRect(); shu.x = ev.clientX - r.left; shu.y = ev.clientY - r.top;
      shu.q = shu.y > ding - 10 ? 1 : 0;
    }, { passive: true });
    gate.addEventListener("pointerleave", () => { shu.q = 0; });
    // 在空白处点一下：涟漪之外，水里也荡开
    document.addEventListener("lz-dian", ev => {
      const r = cv.getBoundingClientRect(), y = ev.detail.y - r.top;
      if (y > 0 && y < H) bo(ev.detail.x - r.left, Math.max(y, ding));
    });
    return { bo };
  })();
  window.shuiBo = shui.bo;
  if (!jing) setTimeout(() => shui.bo(), 1600);

  /* —— 月亮 —— */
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
  /* 月海是淡墨，高地接近纸白 */
  float mo = pow(max(.8 - bai, 0.), 1.45) * .24;
  /* 球面：靠近明暗分界线慢慢暗下去，外缘略收一点，看得出是圆的 */
  float guang = smoothstep(-.03, .2, dot(n, ri));
  vec3 liang = vec3(.968, .953, .918) * exp(-(mo + pow(r, 6.) * .04) * vec3(1., .975, .93));
  /* 背光的一面是一层淡墨，比云略深：圆缺一眼看得出，新月那几天也看得出有一轮月亮在 */
  vec3 an = vec3(.58, .57, .55) * (.9 + .16 * bai);
  vec3 col = mix(an, liang, guang);
  float a = mix(.3, .975, guang) * (1. - smoothstep(.992, 1., r));
  gl_FragColor = vec4(col * a, a);
}`;
  const bian = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  /* 备好画月亮要用的一切。显卡被系统收回（切走很久、省电、显卡重启、从别的页退回）时画布会变空，
     回来后要重做一遍，所以单独放在一个函数里 */
  let uM, uRi;
  const chuShi = () => {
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
  if (!chuShi()) return tui();

  const jian = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dian = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cha = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const gui = a => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const v3 = o => [o.x, o.y, o.z];

  // 此刻的月亮：屏幕上方是天球北（和 NASA 的图一样），算出“屏幕方向 → 月面方向”的换算和太阳的方向
  const suan = t => {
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

  let qiao = false, tuOk = false, heng = 0, shu = 0, cha2 = 0, dang = suan(new Date());
  const hua1 = () => {
    if (!tuOk || gl.isContextLost()) return;
    // 转动只改“看到月面的哪一块”，太阳还在原来的方向，圆缺不变
    const c = Math.cos(heng), s = Math.sin(heng), cp = Math.cos(shu), sp = Math.sin(shu);
    const R = [[c, s * sp, -s * cp], [0, cp, sp], [s, -c * sp, c * cp]];
    const m = dang.ji.map(row => [0, 1, 2].map(j => row[0] * R[0][j] + row[1] * R[1][j] + row[2] * R[2][j]));
    gl.uniformMatrix3fv(uM, false, [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]]);
    gl.uniform3fv(uRi, dang.ri);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const deng = () => { if (!qiao) { qiao = true; requestAnimationFrame(() => { qiao = false; hua1(); }); } };

  const chiCun = () => {
    const r = an.getBoundingClientRect(), b = 2; // 普通屏幕也按两倍算，月面才不糊
    const w = Math.max(2, Math.round(r.width * b));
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

  /* 显卡把画布收回去了：先告诉浏览器“等能用了请还给我”，还回来就重新备好、重画一遍；
     等了好一阵还没还，就退回一个纸白的圆，月亮不能凭空没了 */
  let diu = 0;
  // 只在页面看得见时计时：标签页在后台时浏览器本来就不还，回来才还，不能因为等久了就放弃
  const dengHuan = () => {
    clearTimeout(diu);
    if (!document.hidden) diu = setTimeout(() => { if (gl.isContextLost()) tui(); }, 6000);
  };
  hua.addEventListener("webglcontextlost", ev => { ev.preventDefault(); tuOk = false; dengHuan(); });
  hua.addEventListener("webglcontextrestored", () => {
    clearTimeout(diu);
    if (!chuShi()) return tui();
    if (tp.complete && tp.naturalWidth) shangTu();
  });
  // 切回来、或从别的页退回来时，看一眼月亮还在不在；不在就催一下
  const kanYue = () => {
    if (document.hidden) return;
    if (gl.isContextLost()) { dengHuan(); const e = gl.getExtension("WEBGL_lose_context"); if (e) e.restoreContext(); }
    else if (tuOk) deng();
  };
  document.addEventListener("visibilitychange", kanYue);
  addEventListener("pageshow", kanYue);
  document.addEventListener("lz-huilai", kanYue);

  /* —— 农历几、什么月 —— */
  const SHU = "一二三四五六七八九十";
  const nongLi = d => d === 10 ? "初十" : d === 20 ? "二十" : d === 30 ? "三十" : d < 11 ? "初" + SHU[d - 1] : d < 20 ? "十" + SHU[d - 11] : "廿" + SHU[d - 21];
  const riShu = t => Math.floor((t.getTime() + 8 * 36e5) / 864e5); // 按中国时间算第几天
  const shuos = [];  // 前后两个月的新月时刻：新月那天（中国时间）就是初一
  {
    let q = new Date(Date.now() - 62 * 864e5);
    for (let i = 0; i < 6; i++) { const f = A.SearchMoonPhase(0, q, 40); if (!f) break; shuos.push(f.date); q = new Date(f.date.getTime() + 864e5); }
  }
  const mingZi = t => {
    const j = A.MoonPhase(t);
    return j < 8 || j >= 352 ? "新月" : j < 82 ? "蛾眉月" : j < 98 ? "上弦月" : j < 172 ? "盈凸月" : j < 188 ? "满月" : j < 262 ? "亏凸月" : j < 278 ? "下弦月" : "残月";
  };
  const shuo = (t, d) => {
    const qian = shuos.filter(s => riShu(s) <= riShu(t)).pop();
    const ri = qian ? nongLi(Math.min(30, riShu(t) - riShu(qian) + 1)) : "";
    const zhi = d === 0 ? "今夜" : d > 0 ? d + " 天后" : -d + " 天前";
    hao.textContent = zhi + " · " + (ri ? ri + " · " : "") + mingZi(t);
  };
  shuo(new Date(), 0);
  // 读屏软件也能知道今晚的月亮
  const miaoShu = () => { an.setAttribute("aria-label", "月亮，" + hao.textContent + "。按左右方向键转动，回车打开月相滑杆"); };
  miaoShu();

  /* —— 滑杆：看前后半个月 —— */
  let tiaoDeng = false;
  tiao.addEventListener("input", () => {
    cha2 = +tiao.value;
    if (tiaoDeng) return;
    tiaoDeng = true;
    requestAnimationFrame(() => {
      tiaoDeng = false;
      const t = new Date(Date.now() + cha2 * 864e5);
      dang = suan(t); hua1(); shuo(t, cha2); miaoShu(); xianHui();
    });
  });

  /* —— 打开、收起 —— */
  const kai = k => {
    an.setAttribute("aria-expanded", k ? "true" : "false");
    ban.hidden = false;
    ban.classList.toggle("kai", k);
    if (M && !jing) M.animate(ban, { opacity: k ? [0, 1] : [1, 0], y: k ? [-6, 0] : [0, -4] }, { duration: k ? .6 : .3, ease: CHU }).then(() => { if (!an.matches("[aria-expanded=true]")) ban.hidden = true; });
    else ban.hidden = !k;
    if (k) {
      shui.bo(an.getBoundingClientRect().left + an.offsetWidth / 2 - document.querySelector(".shui").getBoundingClientRect().left);
      /* 手机上滑杆挂在第一屏下面。点开后滚进来，不然像没打开 */
      requestAnimationFrame(() => {
        if (an.getAttribute("aria-expanded") !== "true") return;
        const que = Math.ceil(ban.getBoundingClientRect().bottom + 16 - innerHeight);
        if (que > 1) scrollBy({ top: que, behavior: jing ? "auto" : "smooth" });
      });
    }
  };
  const xianHui = () => { hui.hidden = !(cha2 || Math.abs(heng) > .01 || Math.abs(shu) > .01); };
  const fuYuan = () => {
    // 转回最近的一圈，不倒着转好几圈
    const he = heng - Math.round(heng / (Math.PI * 2)) * Math.PI * 2;
    heng = he;
    if (M && !jing) {
      Promise.all([
        M.animate(heng, 0, { duration: 1.1, ease: CHU, onUpdate: x => { heng = x; deng(); } }),
        M.animate(shu, 0, { duration: 1.1, ease: CHU, onUpdate: x => { shu = x; deng(); } }),
        M.animate(cha2, 0, { duration: 1.1, ease: CHU, onUpdate: x => { tiao.value = x; dang = suan(new Date(Date.now() + x * 864e5)); deng(); } }),
      ]).then(wan);
    } else { heng = 0; shu = 0; tiao.value = 0; dang = suan(new Date()); deng(); wan(); }
    cha2 = 0;
    function wan() { heng = 0; shu = 0; tiao.value = 0; dang = suan(new Date()); deng(); shuo(new Date(), 0); miaoShu(); xianHui(); }
  };
  hui.addEventListener("click", fuYuan);

  /* —— 拖动：转一转，松手后顺势再转一点 —— */
  let an0 = null, yi = 0, shangX = 0, shangY = 0, shangT = 0, su = [0, 0], gua = null;
  const liang = () => Math.PI / Math.max(an.offsetWidth, 1) * 1.1; // 拖过一个月亮的宽度，大约转半圈
  an.addEventListener("pointerdown", ev => {
    if (ev.button) return;
    an.setPointerCapture(ev.pointerId);
    an0 = ev.pointerType; yi = 0; shangX = ev.clientX; shangY = ev.clientY; shangT = performance.now(); su = [0, 0];
    if (gua) { gua.stop(); gua = null; }
    an.classList.add("na");
  });
  an.addEventListener("pointermove", ev => {
    if (!an0) return;
    const dx = ev.clientX - shangX, dy = ev.clientY - shangY, now = performance.now(), dt = Math.max(now - shangT, 1);
    yi += Math.abs(dx) + Math.abs(dy);
    heng += dx * liang();
    if (an0 === "mouse" || an0 === "pen") shu = Math.max(-1.3, Math.min(1.3, shu + dy * liang())); // 手指上下滑是翻页，只让它左右转
    su = [dx / dt, dy / dt]; shangX = ev.clientX; shangY = ev.clientY; shangT = now;
    deng(); xianHui();
  });
  const fang = ev => {
    if (!an0) return;
    an0 = null; an.classList.remove("na");
    if (yi > 6) { // 这次是拖，不算点；挡掉紧接着的那次点击
      an.dataset.tuo = "1";
      setTimeout(() => { delete an.dataset.tuo; }, 0);
      if (M && !jing && performance.now() - shangT < 80 && Math.abs(su[0]) > .05) {
        gua = M.animate(heng, heng + su[0] * 260 * liang(), { duration: 1.4, ease: CHU, onUpdate: x => { heng = x; deng(); } });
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

  // 页面开得久了，月亮也跟着走：半小时算一次（正在自己调的时候不打扰）
  setInterval(() => { if (!cha2 && !document.hidden) { dang = suan(new Date()); hua1(); shuo(new Date(), 0); miaoShu(); } }, 18e5);
})();
