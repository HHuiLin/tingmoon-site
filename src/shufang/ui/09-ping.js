  const pg = { on: false, book: null, two: true, f: 0, maxF: 0, leaves: 0 };
  const pgNum = n => n >= 10000 ? `${Math.round(n / 1000) / 10} 万` : String(n);
  const pgMobile = () => matchMedia("(max-width: 767px)").matches;
  const pgPark = () => { $("xz-zhai-m").append($("xz-zhai")); $("xz-liao-m").append($("xz-liao")); };
  const LOOK_AHEAD_BLOCKS = 3;
  const packInOrderLookingAhead = (hs, room) => {
    const pages = [], rest = hs.map((_, i) => i);
    while (rest.length) {
      const cur = [rest.shift()]; let used = hs[cur[0]];
      for (;;) {
        const k = rest.slice(0, LOOK_AHEAD_BLOCKS).findIndex(i => used + hs[i] <= room);
        if (k < 0) break;
        const i = rest.splice(k, 1)[0]; cur.push(i); used += hs[i];
      }
      pages.push(cur);
    }
    return pages;
  };
  const pgPack = (blocks, two) => {
    if (!blocks.length) return [];
    const vh = innerHeight, vw = innerWidth;
    const ph = two ? Math.min(vh - 190, vw * .92 / 1.28, 860) : Math.min(vh - 200, (vw - 36) / .64, 860), pw = ph * .64;
    const fs = Math.max(13.5, ph * .0216);
    const m = document.createElement("div");
    m.style.cssText = `position:fixed;left:-9999px;top:0;width:${pw}px;font-size:${fs}px;visibility:hidden;pointer-events:none`;
    m.innerHTML = `<div class="ye ye-r" style="position:relative;inset:auto;height:${ph}px"><div class="ye-nei" style="overflow:visible;height:auto">${blocks.map(x => `<div class="mx">${x}</div>`).join("")}</div></div>`;
    document.body.append(m);
    const nei = m.querySelector(".ye-nei"), cs = getComputedStyle(nei);
    const bottomSlack = fs * .6;
    const room = ph - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - bottomSlack;
    const hs = [...m.querySelectorAll(".mx")].map(e => e.offsetHeight + parseFloat(getComputedStyle(e.firstElementChild).marginBottom || 0));
    m.remove();
    return packInOrderLookingAhead(hs, room).map(page => page.map(i => blocks[i]).join(""));
  };
  const SHELF_SLOTS_PAGE = `<div data-slot="zhai"></div><div data-slot="liao"></div>`;
  const pgPages = (b, two) => {
    const p = b.ping, hua = p ? p.hua || [] : [], out = [];
    const idx = shuDan.indexOf(b) + 1;
    out.push(`<h2 class="pg-bm">${yi(b.ming)}</h2><p class="pg-zz">${yi(b.zuozhe)} · ${yi(b.shidai)}</p>${p && p.chu ? `<p class="pg-chu">${yi(p.chu)}</p>` : ""}<p class="pg-jie">${yi(b.jieshao || "")}</p>${b.hua ? `<p class="pg-jie pg-wo">${yi(b.hua)}</p>` : ""}`);
    out.push(SHELF_SLOTS_PAGE);
    pgPack(hua.map(x => `<div class="hl"><blockquote>${yi(x.t)}</blockquote>${x.n ? `<p class="pg-n">${pgNum(x.n)}</p>` : ""}`
      + ((x.xiang || []).length ? `<ul class="pg-x">${x.xiang.map(c => `<li>${yi(c.t)}${c.n ? `<span>♡ ${pgNum(c.n)}</span>` : ""}</li>`).join("")}</ul>` : "") + `</div>`), two).forEach(h => out.push(h));
    const end = `<div class="pg-fan"><button type="button" data-hu="-1"${idx <= 1 ? " hidden" : ""}>← 上一本</button><button type="button" data-hu="1"${idx >= shuDan.length ? " hidden" : ""}>下一本 →</button></div>`;
    const blankToEvenSpread = two && (out.length + 1) % 2;
    if (blankToEvenSpread) out.push("");
    out.push(end);
    return out;
  };
  const pgFace = (h, i, side) => `<div class="ye ye-${side}" ${h ? "" : `aria-hidden="true"`}><div class="ye-nei">${h}</div>${h && i > 0 ? `<span class="pgno">${i + 1}</span>` : ""}</div>`;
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
  const TURNING_LEAF_Z = 300, LEAF_SETTLE_MS = 850;
  const pgApply = first => {
    const box = $("xz-book"), leaves = [...box.querySelectorAll(".lf")], f = pg.f;
    leaves.forEach((el, i) => {
      const turned = i < f, changed = !first && el.classList.contains("tu") !== turned;
      el.classList.toggle("tu", turned);
      el.style.zIndex = changed ? TURNING_LEAF_Z : turned ? i : 200 - i;
      if (changed) setTimeout(() => { el.style.zIndex = el.classList.contains("tu") ? i : 200 - i; }, LEAF_SETTLE_MS);
      el.inert = !(pg.two ? (i === f || i === f - 1) : i === f);
    });
    const base = box.querySelector(".ye-base"); if (base) base.inert = f !== 0;
    box.querySelector(".bk-no").textContent = `${f + 1} / ${pg.maxF + 1}`;
    box.querySelector('[data-pg="-1"]').disabled = f <= 0;
    box.querySelector('[data-pg="1"]').disabled = f >= pg.maxF;
  };
  const pgGo = f => { f = Math.max(0, Math.min(pg.maxF, f)); if (!pg.on || f === pg.f) return; pg.f = f; pgApply(false); };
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
  const { DRAG_SLOP, FLICK_V, FLICK_MIN, velocityTracker } = tanhuang;
  const TURN_DEG_SPREAD = 180, TURN_DEG_SINGLE = 100, PAST_HALF = .5, EDGE_GIVE_PX = 14, EDGE_GIVE_SOFTNESS = 120;
  const pgV = velocityTracker();
  let pd = null, pgDragged = false;
  const pgLeaves = () => [...pgBox.querySelectorAll(".lf")];
  const leafAngle = (dir, p) => -(pg.two ? TURN_DEG_SPREAD : TURN_DEG_SINGLE) * (dir > 0 ? p : 1 - p);
  const leafOpacity = (dir, p) => pg.two ? "" : String(Math.min(1, Math.max(0, 1 - (Math.abs(leafAngle(dir, p)) / TURN_DEG_SINGLE - .55) / .45)));
  const settleLeaf = (el, after) => {
    el.style.transition = `transform var(--dur-unfold) var(--ease-out), opacity var(--dur-fast) var(--ease-out)`;
    void el.offsetWidth;
    after();
    el.style.transform = ""; el.style.opacity = "";
    setTimeout(() => { el.style.transition = ""; }, tanhuang.ms("--dur-unfold"));
  };
  const settleEdge = pages => {
    pages.style.transition = `transform var(--spring-settle-dur, var(--dur-base)) var(--spring-settle, var(--ease-out))`;
    pages.style.transform = "";
    setTimeout(() => { pages.style.transition = ""; }, tanhuang.ms("--spring-settle-dur") || tanhuang.ms("--dur-base"));
  };
  const dragLeafFor = dir => {
    if (dir > 0 ? pg.f >= pg.maxF : pg.f <= 0) return null;
    return pgLeaves()[dir > 0 ? pg.f : pg.f - 1];
  };
  const releaseLeaf = (d, commit) => {
    const el = d.leaf;
    settleLeaf(el, () => { if (commit) { pg.f += d.dir; pgApply(false); } else el.style.zIndex = d.z; });
  };
  pgBox.addEventListener("pointerdown", ev => {
    if (!pg.on || ev.button !== 0 || ev.target.closest("button, textarea, input, a")) { pd = null; return; }
    pd = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, axis: null, dir: 0, leaf: null, z: "", p: 0, span: pgBox.getBoundingClientRect().width * (pg.two ? 1 : .9) };
    pgV.reset(ev.timeStamp, ev.clientX);
  });
  pgBox.addEventListener("pointermove", ev => {
    const d = pd;
    if (!d || ev.pointerId !== d.id) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    if (!d.axis) {
      if (Math.hypot(dx, dy) < DRAG_SLOP) return;
      if (Math.abs(dy) > Math.abs(dx)) { pd = null; return; }
      d.axis = "x";
      try { pgBox.setPointerCapture(ev.pointerId); } catch {}
      pgBox.querySelector(".bk-pages").classList.add("la");
    }
    pgV.push(ev.timeStamp, ev.clientX);
    const dir = dx < 0 ? 1 : -1;
    if (dir !== d.dir) {
      if (d.leaf) { d.leaf.style.transform = ""; d.leaf.style.opacity = ""; d.leaf.style.transition = ""; d.leaf.style.zIndex = d.z; }
      d.dir = dir; d.leaf = dragLeafFor(dir);
      if (d.leaf) { d.z = d.leaf.style.zIndex; d.leaf.style.transition = "none"; d.leaf.style.zIndex = TURNING_LEAF_Z; }
    }
    const pages = pgBox.querySelector(".bk-pages");
    if (!d.leaf) {
      pages.style.transition = "none";
      pages.style.transform = `translateX(${(-dir * EDGE_GIVE_PX * (1 - Math.exp(-Math.abs(dx) / EDGE_GIVE_SOFTNESS))).toFixed(1)}px)`;
      return;
    }
    if (pages.style.transform) settleEdge(pages);
    d.p = Math.min(1, Math.abs(dx) / d.span);
    d.leaf.style.transform = `rotateY(${leafAngle(dir, d.p).toFixed(2)}deg)`;
    d.leaf.style.opacity = leafOpacity(dir, d.p);
  });
  const endDrag = (ev, cancelled) => {
    const d = pd; pd = null;
    if (!d || ev.pointerId !== d.id || !d.axis) return;
    pgDragged = true; setTimeout(() => { pgDragged = false; });
    const pages = pgBox.querySelector(".bk-pages");
    pages.classList.remove("la");
    if (pages.style.transform) settleEdge(pages);
    if (!d.leaf) return;
    const v = pgV.perSec(), dx = ev.clientX - d.x;
    const flicked = Math.abs(v) > FLICK_V && Math.abs(dx) > FLICK_MIN && Math.sign(-v) === d.dir;
    releaseLeaf(d, !cancelled && (d.p > PAST_HALF || flicked));
  };
  pgBox.addEventListener("pointerup", ev => endDrag(ev, false));
  pgBox.addEventListener("pointercancel", ev => endDrag(ev, true));
  pgBox.addEventListener("click", ev => { if (pgDragged) { ev.stopPropagation(); pgDragged = false; } }, true);
  const WHEEL_IDLE_RESET_MS = 220, WHEEL_ONE_TURN_MS = 780, WHEEL_MIN_DELTA = 40;
  const pageTextStillScrolls = (ev, d) => {
    const nei = ev.target.closest && ev.target.closest(".ye-nei");
    if (!(nei && Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) && nei.scrollHeight > nei.clientHeight + 2)) return false;
    const atEnd = d > 0 ? nei.scrollTop + nei.clientHeight >= nei.scrollHeight - 2 : nei.scrollTop <= 0;
    return !atEnd;
  };
  let pgWheelAt = 0, pgAcc = 0, pgAccT = 0;
  xiang.addEventListener("wheel", ev => {
    if (!pg.on) return;
    const d = Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
    if (pageTextStillScrolls(ev, d)) return;
    ev.preventDefault();
    const now = performance.now();
    if (now - pgAccT > WHEEL_IDLE_RESET_MS) pgAcc = 0;
    pgAccT = now; pgAcc += d;
    if (now - pgWheelAt < WHEEL_ONE_TURN_MS || Math.abs(pgAcc) < WHEEL_MIN_DELTA) return;
    pgWheelAt = now; pgGo(pg.f + (pgAcc > 0 ? 1 : -1)); pgAcc = 0;
  }, { passive: false });
  let pgRz;
  addEventListener("resize", function repackPagesAfterResize() { if (!pg.on) return; clearTimeout(pgRz); pgRz = setTimeout(() => { const b = shuDan.find(x => x.id === pg.book), f = pg.f, two = pg.two; if (!b) return; pgBuild(b); if (pg.two === two) { pg.f = Math.min(f, pg.maxF); pgApply(true); } }, 300); });
