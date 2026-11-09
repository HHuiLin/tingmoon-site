  /* —— 数据与摆法 —— */
  let shuDan = [], N = 0, COP = 3, V = 0;
  let G = { H: 380, D: 243, k: 1.9, ws: [], gap: [], Pc: [], L: 1, gapAvg: 0, avgW: 60 };
  let xinShu = new Set();
  const gao = b => Math.round(184 + (shu(b.h, 140, 280, 200) - 182) * .3);
  const sui = (id, k) => { let h = k * 97; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };
  const zhuang = b => ["xian", "jing", "ping"].includes(b.zhuang) ? b.zhuang : "ping";
  const d0Of = b => Math.max(18, shu(b.d, 6, 44, 18));
  const fengMian = b => b.zhuang === "xian" ? `<span class="tiqian">${yi(b.ming)}</span>`
    : b.zhuang === "jing" ? `<span class="kuang"></span><span class="bt">${yi(b.ming)}</span><span class="zz">${yi(b.zuozhe)}</span>`
    : `<span class="bt">${yi(b.ming)}</span><span class="kuai ${b.xing === "hu" ? "hu" : "yuan"}"></span><span class="zz">${yi(b.zuozhe)}</span>`;
  const jiMian = b => `<span class="jm"><b>${yi(b.ming)}</b>${b.zhuang !== "xian" && d0Of(b) >= 22 && (b.ming + b.zuozhe).length <= 9 ? `<small>${yi(b.zuozhe)}</small>` : ""}</span>`;
  const seVars = b => `--se:${se(b.se, "#8A8170")};--zi:${se(b.zi, "#2C2A27")};--dian:${se(b.dian, "var(--zhu)")}`;

  // 量一量：书高从样式里读（用一个看不见的小块量出来），厚度、间隙都跟着它走
  const geo = () => {
    const H = probe.offsetHeight || G.H;
    G.H = H; G.D = H * .64; G.k = H / 196;
    tai.style.setProperty("--k", G.k.toFixed(3));
    if (!N) return;
    G.ws = shuDan.map(b => d0Of(b) * H / 165);
    G.gap = shuDan.map(b => H * (.006 + sui(b.id, 9) * .018));
    let x = 0;
    G.Pc = G.ws.map((w, i) => { const c = x + w / 2; x += w + G.gap[i]; return c; });
    G.L = x; G.gapAvg = x / N - G.ws.reduce((a, b) => a + b, 0) / N; G.avgW = x / N;
    tapes.forEach((t, v) => t.style.setProperty("--ws", G.ws[v % N].toFixed(2) + "px"));
  };

  const tapes = [], lifts = [], visb = [], rs = [], lastTf = [], lastZ = [], lastO = [];
  const buildTapes = () => {
    stage.innerHTML = Array.from({ length: V }, (_, v) => {
      const i = v % N, b = shuDan[i];
      return `<div class="tape shu zh-${zhuang(b)}" data-v="${v}" style="${seVars(b)};--d0:${d0Of(b)};--qian:${(.985 + sui(b.id, 2) * .02).toFixed(3)};--an:${(sui(b.id, 3) * .06).toFixed(3)}">
        <div class="sp">${jiMian(b)}${xinShu.has(b.id) ? '<i class="xd"></i>' : ""}</div>
        <div class="cv"><div class="fm">${fengMian(b)}</div></div>
      </div>`;
    }).join("");
    tapes.length = 0; tapes.push(...stage.children);
    lifts.length = visb.length = rs.length = lastTf.length = lastZ.length = lastO.length = 0;
    tapes.forEach((t, v) => { lifts.push(0); visb.push(true); rs.push(99);
    });
  };

