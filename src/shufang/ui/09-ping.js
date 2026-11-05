  /* —— 摊开的书 ——
     每本书点开后，整本书摊在页面上：电脑上左一页、右一页，像真书；手机上一次一页。所有书都是同一个样子。
     页的顺序：书名页（左）｜读后感、写书评、大家聊（右，第一页，一页里自己滚）→ 微信读书的热门划线（按页高自动排，一页放几条）→ 尾页（上一本 / 下一本）。页上不放小标题、提示和口号，靠排版本身说明。
     没有 ping 数据的书，划线那几页先没有，等收集好了加进 shufang.json 就自动出现。
     读后感（xz-zhai）和大家聊（xz-liao）是 07-shelf.js 管的真实功能（要登录才能写），这里只是把它们搬到书页里；换书、合书之前先“停回”原处，免得被清掉。
     翻页：一张纸绕书脊翻过去（淡淡的明暗，快而轻）。方式：下面的 ‹ ›、键盘 ← →（PageUp / PageDown）、鼠标滚轮、鼠标或手指左右划。
     只收好评和正面的话。ping 的格式：
     { chu: 书名页上的一行（如“微信读书推荐 90.3%”）, hua: [{ n: 划线人数, t: 原句, xiang: [{ n: 同感人数, t: 想法 }] }] }。豆瓣书评不收。 */
  const pg = { on: false, book: null, two: true, f: 0, maxF: 0, leaves: 0 };
  const pgNum = n => n >= 10000 ? `${Math.round(n / 1000) / 10} 万` : String(n);
  const pgMobile = () => matchMedia("(max-width: 767px)").matches;
  const pgPark = () => { $("xz-zhai-m").append($("xz-zhai")); $("xz-liao-m").append($("xz-liao")); };
  // 热门划线按“一页放得下多少”自动排：先量每一块（划线＋它下面的想法）有多高，再一页页往里装，装不下换下一页。
  // 没有想法的划线只是矮一点，不会单独成页；以后加多少条都是这个规矩。在页面外量，字号、宽度和真页一样。
  const pgPack = (blocks, two) => {
    if (!blocks.length) return [];
    const vh = innerHeight, vw = innerWidth;
    const ph = two ? Math.min(vh - 190, vw * .92 / 1.28, 860) : Math.min(vh - 200, (vw - 36) / .64, 860), pw = ph * .64;
    const fs = Math.max(13.5, ph * .0216);
    const eye = ""; // 页上没有小标题：划线本身就是内容
    const m = document.createElement("div");
    m.style.cssText = `position:fixed;left:-9999px;top:0;width:${pw}px;font-size:${fs}px;visibility:hidden;pointer-events:none`;
    m.innerHTML = `<div class="ye ye-r" style="position:relative;inset:auto;height:${ph}px"><div class="ye-nei" style="overflow:visible;height:auto">${blocks.map(x => `<div class="mx">${x}</div>`).join("")}</div></div>`;
    document.body.append(m);
    const nei = m.querySelector(".ye-nei"), cs = getComputedStyle(nei);
    const room = ph - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - fs * .6; // 留一点余地，别排得贴底
    const eyeH = 0;
    const hs = [...m.querySelectorAll(".mx")].map(e => e.offsetHeight + parseFloat(getComputedStyle(e.firstElementChild).marginBottom || 0));
    m.remove();
    // 一页一页装：先放排在最前的；放不下下一条时，往后看两条，有矮的、放得进去的就先放它（热门程度只差一点点，页面更满）
    const pages = [], rest = blocks.map((_, i) => i);
    while (rest.length) {
      const cur = [rest.shift()]; let used = eyeH + hs[cur[0]];
      for (;;) {
        const k = rest.slice(0, 3).findIndex(i => used + hs[i] <= room);
        if (k < 0) break;
        const i = rest.splice(k, 1)[0]; cur.push(i); used += hs[i];
      }
      pages.push(cur.map(i => blocks[i]));
    }
    return pages.map(g => g.join(""));
  };
  const pgPages = (b, two) => {
    const p = b.ping, hua = p ? p.hua || [] : [], out = [];
    const idx = shuDan.indexOf(b) + 1;
    out.push(`<h2 class="pg-bm">${yi(b.ming)}</h2><p class="pg-zz">${yi(b.zuozhe)} · ${yi(b.shidai)}</p>${p && p.chu ? `<p class="pg-chu">${yi(p.chu)}</p>` : ""}<p class="pg-jie">${yi(b.jieshao || "")}</p>${b.hua ? `<p class="pg-jie pg-wo">${yi(b.hua)}</p>` : ""}`);
    out.push(`<div data-slot="zhai"></div><div data-slot="liao"></div>`); // 第一页右边：读后感、写书评，下面接着大家聊（都要登录才能写）；字多了这一页自己滚
    pgPack(hua.map(x => `<div class="hl"><blockquote>${yi(x.t)}</blockquote>${x.n ? `<p class="pg-n">${pgNum(x.n)}</p>` : ""}`
      + ((x.xiang || []).length ? `<ul class="pg-x">${x.xiang.map(c => `<li>${yi(c.t)}${c.n ? `<span>♡ ${pgNum(c.n)}</span>` : ""}</li>`).join("")}</ul>` : "") + `</div>`), two).forEach(h => out.push(h));
    // 尾页：电脑上要凑成偶数页（左右各一），不够就补一张空白页
    const end = `<div class="pg-fan"><button type="button" data-hu="-1"${idx <= 1 ? " hidden" : ""}>← 上一本</button><button type="button" data-hu="1"${idx >= shuDan.length ? " hidden" : ""}>下一本 →</button></div>`;
    if (two && (out.length + 1) % 2) out.push("");
    out.push(end);
    return out;
  };
  const pgFace = (h, i, side) => `<div class="ye ye-${side}" ${h ? "" : `aria-hidden="true"`}><div class="ye-nei">${h}</div>${h && i > 0 ? `<span class="pgno">${i + 1}</span>` : ""}</div>`;
  // 摊开一本书：写进 #xz-book。每张“叶子”正面是右页、反面是左页；翻过去的叶子落到左边
  const pgBuild = b => {
    pgPark();
    const two = !pgMobile(), pages = pgPages(b, two), box = $("xz-book");
    pg.on = true; pg.book = b.id; pg.two = two; pg.f = 0;
    let h = "";
    if (two) {
      h += `<div class="ye-base">${pgFace(pages[0], 0, "l")}</div>`;
      for (let i = 0; i < pages.length / 2; i++) h += `<div class="lf"><div class="fa">${pgFace(pages[2 * i + 1] ?? "", 2 * i + 1, "r")}</div><div class="ba">${pgFace(pages[2 * i + 2] ?? "", 2 * i + 2, "l")}</div></div>`;
      pg.leaves = Math.ceil((pages.length - 1) / 2);
    } else {
      pages.forEach((p, i) => { h += `<div class="lf"><div class="fa">${pgFace(p, i, "r")}</div></div>`; });
      pg.leaves = pages.length;
    }
    pg.maxF = pg.leaves - 1;
    box.className = "xz-book " + (two ? "liang" : "dan");
    box.setAttribute("role", "group"); box.setAttribute("aria-label", `《${b.ming}》`);
    box.innerHTML = `<div class="bk-pages">${h}</div><div class="bk-ji"></div>`
      + `<nav class="bk-nav"><button type="button" data-pg="-1" aria-label="上一页">‹</button><span class="bk-no" aria-live="polite"></span><button type="button" data-pg="1" aria-label="下一页">›</button></nav>`;
    box.querySelector('[data-slot="zhai"]').append($("xz-zhai"));
    box.querySelector('[data-slot="liao"]').append($("xz-liao"));
    box.hidden = false; xiang.classList.add("shu-ye");
    pgApply(true);
  };
  const pgOff = () => { pgPark(); pg.on = false; $("xz-book").hidden = true; $("xz-book").innerHTML = ""; xiang.classList.remove("shu-ye"); };
  const pgApply = first => {
    const box = $("xz-book"), leaves = [...box.querySelectorAll(".lf")], f = pg.f;
    leaves.forEach((el, i) => {
      const turned = i < f, changed = !first && el.classList.contains("tu") !== turned;
      el.classList.toggle("tu", turned);
      // 正在翻的那张压在最上面，翻完再放回原来的层
      el.style.zIndex = changed ? 300 : turned ? i : 200 - i;
      if (changed) setTimeout(() => { el.style.zIndex = el.classList.contains("tu") ? i : 200 - i; }, 850);
      el.inert = !(pg.two ? (i === f || i === f - 1) : i === f);
    });
    const base = box.querySelector(".ye-base"); if (base) base.inert = f !== 0;
    box.querySelector(".bk-no").textContent = `${f + 1} / ${pg.maxF + 1}`;
    box.querySelector('[data-pg="-1"]').disabled = f <= 0;
    box.querySelector('[data-pg="1"]').disabled = f >= pg.maxF;
  };
  const pgGo = f => { f = Math.max(0, Math.min(pg.maxF, f)); if (!pg.on || f === pg.f) return; pg.f = f; pgApply(false); };
  const pgBookOpen = () => pg.on;
  const pgKey = ev => {
    if (!pg.on || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return false;
    if (ev.key === "ArrowRight" || ev.key === "PageDown") { ev.preventDefault(); pgGo(pg.f + 1); return true; }
    if (ev.key === "ArrowLeft" || ev.key === "PageUp") { ev.preventDefault(); pgGo(pg.f - 1); return true; }
    return false;
  };
  const pgBox = $("xz-book");
  pgBox.addEventListener("click", ev => {
    const hu = ev.target.closest("button[data-hu]");
    if (hu) return huan(+hu.dataset.hu);
    const btn = ev.target.closest("button[data-pg]");
    if (btn) pgGo(pg.f + (+btn.dataset.pg));
  });
  // 左右划（鼠标按住或手指）。在输入框、按钮上按下的不算
  let pgX = null, pgY = null;
  pgBox.addEventListener("pointerdown", ev => {
    if (ev.target.closest("button, textarea, input")) { pgX = null; return; }
    pgX = ev.clientX; pgY = ev.clientY;
    try { pgBox.setPointerCapture(ev.pointerId); } catch {} // 拖着翻页时，鼠标滑出书外松手，也算这次划动
  });
  pgBox.addEventListener("pointerup", ev => {
    if (pgX === null) return;
    const dx = ev.clientX - pgX, dy = ev.clientY - pgY; pgX = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
    pgGo(pg.f + (dx < 0 ? 1 : -1));
  });
  pgBox.addEventListener("pointercancel", () => { pgX = null; });
  // 滚轮：往下/往右是下一页，往上/往左是上一页。一次滚动只翻一页，滚得再猛也要等翻完。
  // 这一页里的字比页还长（比如读后感、大家聊）时，滚轮先让它自己滚，滚到头了再翻页
  let pgWheelAt = 0, pgAcc = 0, pgAccT = 0;
  xiang.addEventListener("wheel", ev => {
    if (!pg.on) return;
    const d = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
    const nei = ev.target.closest && ev.target.closest(".ye-nei");
    if (nei && Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) && nei.scrollHeight > nei.clientHeight + 2) {
      const atEnd = d > 0 ? nei.scrollTop + nei.clientHeight >= nei.scrollHeight - 2 : nei.scrollTop <= 0;
      if (!atEnd) return;
    }
    ev.preventDefault();
    const now = performance.now();
    if (now - pgAccT > 220) pgAcc = 0; // 隔了一会儿，重新数
    pgAccT = now; pgAcc += d;
    if (now - pgWheelAt < 780 || Math.abs(pgAcc) < 40) return;
    pgWheelAt = now; pgGo(pg.f + (pgAcc > 0 ? 1 : -1)); pgAcc = 0;
  }, { passive: false });
  // 窗口大小变了（含手机和电脑的分界），页高、页宽跟着变，重新排一次页，停在原来翻到的那面附近
  let pgRz;
  addEventListener("resize", () => { if (!pg.on) return; clearTimeout(pgRz); pgRz = setTimeout(() => { const b = shuDan.find(x => x.id === pg.book), f = pg.f, two = pg.two; if (!b) return; pgBuild(b); if (pg.two === two) { pg.f = Math.min(f, pg.maxF); pgApply(true); } }, 300); });
