  const bookListInPageOrFetched = async (signal) => {
    try { return JSON.parse(document.getElementById("shufang-data").textContent); } catch (e) {}
    const r = await fetch("assets/shufang.json", { signal });
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  };
  const byCategoryOrderThenTallest = (leiXu) => (x, y) => leiXu.indexOf(x.lei || "其他") - leiXu.indexOf(y.lei || "其他") || gao(y) - gao(x);
  let banZhe = false;
  const banShu = async () => {
    if (banZhe) return;
    banZhe = true;
    if (!ying.firstChild) fangYing();
    zhuangTai("zhong");
    const t1 = setTimeout(() => zhuangTai("zhong", "", "正在把书搬上书架"), 600);
    const t2 = setTimeout(() => zhuangTai("zhong", "", "网有点慢，书还在路上"), 4000);
    const ctl = new AbortController(), t3 = setTimeout(() => ctl.abort(), 15000);
    try {
      if (PREVIEW_STATE.slowNetwork) await deng(6500);
      if (PREVIEW_STATE.loadFails) { await deng(900); throw new Error("ceshi"); }
      const data = await bookListInPageOrFetched(ctl.signal);
      shuDan = (PREVIEW_STATE.emptyShelf ? [] : data.shu || []).filter(b => b && b.id && b.ming);
      clearTimeout(t1); clearTimeout(t2);
      if (!shuDan.length) { fangYing(); zhuangTai("kong", "书架还空着", "读完值得的书，会放到这里"); return; }
      const leiXu = [...new Set(shuDan.map(b => b.lei || "其他"))];
      shuDan.sort(byCategoryOrderThenTallest(leiXu));
      N = shuDan.length; COP = Math.max(3, 2 * Math.ceil(12 / N) + 1); V = COP * N;
      markNewSinceLastVisit();
      document.getElementById("shu-shu").textContent = `${N} 本` + (xinShu.size ? ` · 新上架 ${xinShu.size} 本` : "");
      lei.insertAdjacentHTML("beforeend", `<button type="button" data-lei="" data-i="0">全部</button>` + leiXu.map(l => `<button type="button" data-lei="${yi(l)}" data-i="${shuDan.findIndex(b => (b.lei || "其他") === l)}">${yi(l)}</button>`).join(""));
      buildTapes();
      measureShelf();
      const id = decodeURIComponent(location.hash.slice(1)), hi = shuDan.findIndex(b => b.id === id);
      s = T = N * (COP >> 1) + Math.max(0, hi);
      setActive(mod(Math.round(s), N), 1, true);
      ying.replaceChildren();
      zhuangTai("hao");
      render();
      if (hi >= 0) openDetail(shuDan[hi], { push: false, anim: false });
    } catch (e) {
      clearTimeout(t1); clearTimeout(t2);
      const chongShi = ["再试一次", banShu];
      const openedAsLocalFile = !/^https?:$/.test(location.protocol);
      if (openedAsLocalFile) zhuangTai("shi", "这里读不到书单", "这是直接打开的文件，用本机预览地址打开就能看到书");
      else if (!navigator.onLine) zhuangTai("shi", "现在没有网", "网回来后，书会自己搬上来", chongShi);
      else if (e.name === "AbortError") zhuangTai("shi", "等了太久，书还没搬来", "网可能太慢了，过一会儿再试一次", chongShi);
      else zhuangTai("shi", "书没搬来", "网络可能不稳，过一会儿再试一次", chongShi);
    } finally {
      clearTimeout(t3); banZhe = false;
    }
  };
  addEventListener("online", () => { if (tai.dataset.zt === "shi") banShu(); });
  const markNewSinceLastVisit = () => {
    const d = new Date(), jinRi = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let shang = null;
    try { shang = localStorage.getItem("tingmoon:shufang"); localStorage.setItem("tingmoon:shufang", jinRi); } catch (e) { return; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(shang || "")) xinShu = new Set(shuDan.filter(b => typeof b.ri === "string" && b.ri > shang).map(b => b.id));
  };

