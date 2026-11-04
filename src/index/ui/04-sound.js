  /* 声音跟着节气换：春到初夏是雨，盛夏是雷雨，立春和秋天是风，冬天是炉火。
     全部用浏览器现场合成，不下载任何音频 */
  const SHENG = { yu: "雨声", lei: "雷雨声", feng: "风声", huo: "炉火声" };
  const zhong = JIEQI[ji][3], ming = SHENG[zhong];
  let yin = null;
  const kaiSheng = lei => {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    const zong = ac.createGain(); zong.gain.value = 0; zong.connect(ac.destination);
    const ji = [], hou = (fn, ms) => ji.push(setTimeout(fn, ms));
    // 噪声底子：粉噪声沙沙，褐噪声闷闷的
    const zao = (miao, he) => {
      const len = Math.floor(ac.sampleRate * miao), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (he) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
        else { b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 0.6; }
      }
      return buf;
    };
    const xun = (buf, ...nodes) => {
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      nodes.reduce((a, b) => a.connect(b), s).connect(zong); s.start(); return s;
    };
    const lv = (type, f, q = 0.7) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const zy = v => { const g = ac.createGain(); g.gain.value = v; return g; };
    let mubiao = 0.22;

    if (lei === "yu" || lei === "lei") {
      // 沙沙的雨 + 偶尔一滴落在檐上；盛夏再加远处的雷
      xun(zao(3), lv("highpass", 500), lv("lowpass", 3800), zy(lei === "lei" ? 0.75 : 0.55));
      const di1 = () => {
        const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(1400 + Math.random() * 1600, t);
        o.frequency.exponentialRampToValueAtTime(600, t + 0.08);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.05, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g).connect(zong); o.start(t); o.stop(t + 0.15);
        hou(di1, 180 + Math.random() * 900);
      };
      di1();
      if (lei === "lei") {
        const leiBuf = zao(4, true);
        const leisheng = () => {
          const t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain();
          s.buffer = leiBuf; g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.7 + Math.random() * 0.4, t + 0.25 + Math.random() * 0.4);
          g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);
          s.connect(lv("lowpass", 160)).connect(g).connect(zong); s.start(t); s.stop(t + 3.8);
          hou(leisheng, 9000 + Math.random() * 14000);
        };
        hou(leisheng, 2500);
      }
    } else if (lei === "feng") {
      // 风：一段噪声穿过一个慢慢移动的“窄口”，时强时弱，像风过屋檐
      const kou = lv("bandpass", 420, 0.9), qiang = zy(0.6);
      xun(zao(4), kou, qiang);
      xun(zao(3), lv("highpass", 2200), zy(0.05));
      const zhuan = () => {
        const t = ac.currentTime;
        kou.frequency.setTargetAtTime(240 + Math.random() * 700, t, 1.4);
        qiang.gain.setTargetAtTime(0.3 + Math.random() * 0.7, t, 1.2);
        hou(zhuan, 2200 + Math.random() * 3000);
      };
      zhuan();
      mubiao = 0.26;
    } else {
      // 炉火：低低的呼呼声 + 噼啪的炭火
      xun(zao(4, true), lv("lowpass", 380), zy(0.5));
      const pa = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.04), ac.sampleRate), pd = pa.getChannelData(0);
      for (let i = 0; i < pd.length; i++) pd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / pd.length, 3);
      const pi = () => {
        const n = Math.random() < 0.25 ? 2 + Math.floor(Math.random() * 2) : 1;
        for (let k = 0; k < n; k++) {
          const t = ac.currentTime + k * (0.02 + Math.random() * 0.05), s = ac.createBufferSource(), g = ac.createGain();
          s.buffer = pa; s.playbackRate.value = 0.6 + Math.random() * 1.2;
          g.gain.value = 0.08 + Math.random() * 0.3;
          s.connect(lv("highpass", 1200 + Math.random() * 1500)).connect(g).connect(zong); s.start(t);
        }
        hou(pi, 60 + Math.random() * 520);
      };
      pi();
      mubiao = 0.3;
    }
    zong.gain.linearRampToValueAtTime(mubiao, ac.currentTime + 1.8);
    return { ac, zong, ting: () => ji.forEach(clearTimeout) };
  };
  // 点一下首屏，响一声很轻的磬（只在声音开着时）
  const qing = () => {
    if (!yin) return;
    const { ac, zong } = yin, t = ac.currentTime;
    [[528, 0.05], [792, 0.022], [1320, 0.01]].forEach(([f, v]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 4, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(g).connect(zong); o.start(t); o.stop(t + 2.7);
    });
  };
  const anniu = document.querySelector(".yusheng");
  anniu.querySelector("span").textContent = `开一点${ming}`;
  anniu.addEventListener("click", () => {
    const kai = !anniu.classList.contains("kai");
    anniu.classList.toggle("kai", kai);
    anniu.querySelector("span").textContent = kai ? `关掉${ming}` : `开一点${ming}`;
    if (kai) { yin = kaiSheng(zhong); }
    else if (yin) {
      const y = yin; yin = null; y.ting();
      y.zong.gain.linearRampToValueAtTime(0, y.ac.currentTime + 0.8);
      setTimeout(() => y.ac.close(), 900);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!yin) return;
    if (document.hidden) yin.ac.suspend(); else yin.ac.resume();
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => document.querySelector(".gate").classList.toggle("yuan", !e.isIntersecting)).observe(document.querySelector(".gate"));
  }

