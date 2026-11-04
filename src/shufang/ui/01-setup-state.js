(() => {
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = id => document.getElementById(id);
  const tai = $("tai"), jx = $("jx"), stage = $("stage"), zt = $("zt"), ying = $("ying"), probe = $("probe");
  const lei = $("lei"), zhi = $("zhi"), kai = $("kai"), cur = $("cur"), xiang = $("xiang");
  const capTi = $("cm-ti"), capZhe = $("cm-zhe"), capLei = $("cm-lei");
  const deng = ms => new Promise(r => setTimeout(r, ms));
  const yi = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const se = (v, mo) => /^#[0-9a-f]{3,8}$/i.test(v || "") ? v : mo;
  const shu = (v, xia, shang, mo) => Number.isFinite(+v) ? Math.min(shang, Math.max(xia, +v)) : mo;
  const mod = (a, n) => ((a % n) + n) % n;
  const EASE = "cubic-bezier(.2, .8, .2, 1)", SHEET = "cubic-bezier(.76, 0, .18, 1)";
  // 本机看各种状态：?man=1 网很慢，?shi=1 搬不来，?kong=1 书架空着
  const q = new URLSearchParams(location.search);

  /* —— 书架的状态 —— */
  // 书影：书还没搬来时，架上一排淡淡的书脊轮廓（宽 = 厚度）
  const YING = [[40, 199], [36, 197], [22, 188], [20, 187], [18, 186], [32, 193], [26, 192], [24, 190], [19, 187], [18, 185], [16, 184], [27, 191], [24, 190]];
  const zhuangTai = (lx, biaoti = "", wen = "", anniu) => {
    tai.dataset.zt = lx; tai.setAttribute("aria-busy", lx === "zhong");
    zt.replaceChildren();
    // 断网时，标题上面多一个会动的信号小图（样式在 liuzhuan.css 里，和页底的断网提醒同一套）
    if (lx === "shi" && !navigator.onLine) zt.insertAdjacentHTML("beforeend", `<i class="lz-tuwai lz-duan"><svg class="lz-tu" viewBox="0 0 24 24" aria-hidden="true"><path class="h h3" d="M3.5 9.2a12.5 12.5 0 0 1 17 0"/><path class="h h2" d="M6.5 12.6a8.2 8.2 0 0 1 11 0"/><path class="h h1" d="M9.4 15.8a4 4 0 0 1 5.2 0"/><circle class="d" cx="12" cy="19" r="1.3"/><path class="xie" d="M4.5 4.5l15 15"/></svg></i>`);
    if (biaoti) zt.append(Object.assign(document.createElement("h2"), { textContent: biaoti }));
    if (wen) zt.append(Object.assign(document.createElement("p"), { textContent: wen }));
    if (anniu) {
      const b = Object.assign(document.createElement("button"), { className: "btn", type: "button", textContent: anniu[0] });
      b.addEventListener("click", anniu[1]); zt.append(b);
    }
  };
  const fangYing = () => {
    ying.innerHTML = YING.map(([w, h], i) => `<span class="shu-ying" style="--w:${w};--h:${h};--i:${i}"></span>`).join("");
  };

