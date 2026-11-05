  /* —— 书里的读后感和讨论区 ——
     读后感（xz-zhai）：读者写的，同感多的排前面；AI 整理的那几句只在真人读后感不够 3 条时补位，慢慢退场。
     讨论（xz-liao）：回复只一层。
     都走全站账号（TmId）；服务器在八字站的 /api/shelf（见 bazi-report/functions/api/shelf）。读不用登录，写要登录。 */
  const SHE_BASE = () => (window.TmId && window.TmId.base != null) ? window.TmId.base
    : /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? `http://${location.hostname}:8794` : "https://id.tingmoon.com";
  const sheCall = async (path, body) => {
    const res = await fetch(SHE_BASE() + "/api/shelf/" + path, {
      credentials: "include",
      ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    }).catch(() => { throw new Error("网络不太好，过一会儿再试"); });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(j.error || "网络不太好，过一会儿再试"); e.status = res.status; throw e; }
    return j;
  };
  const she = { book: null, data: null, failed: false, sort: "hot", reply: null, msg: {}, draft: { note: "", comment: "", reply: "" } };
  const sheOpen = () => !(window.TmId && window.TmId.state.ready && !window.TmId.state.open); // 账号还没对外开放时，整块输入都不显示
  const sheAgo = iso => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 90) return "刚刚";
    if (s < 3600) return Math.round(s / 60) + " 分钟前";
    if (s < 86400) return Math.round(s / 3600) + " 小时前";
    if (s < 86400 * 30) return Math.round(s / 86400) + " 天前";
    return iso.slice(0, 10);
  };
  const sheMeta = (n, kind) => `<div class="she-m"><span>${yi(n.nick)}${n.author ? `<i class="zhang">作者</i>` : ""}${n.review ? " · 审核中，通过后别人才看得到" : ` · ${sheAgo(n.at)}`}</span>`
    + (n.review ? "" : `<button type="button" data-a="like" data-t="${kind}:${n.id}" aria-pressed="${n.liked}">${n.liked ? "♥" : "♡"} 同感${n.likes ? " " + n.likes : ""}</button>`)
    + (kind === "c" && !n.review && !n.parent ? `<button type="button" data-a="reply" data-t="${n.id}">回复</button>` : "")
    + (n.mine ? `<button type="button" data-a="del" data-t="${kind}:${n.id}">删除</button>` : (n.review ? "" : `<button type="button" data-a="report" data-t="${kind}:${n.id}">举报</button>`)) + `</div>`;
  const sheEditor = (kind, { ph, max, label }) => `<div class="she-ed" data-k="${kind}"><textarea maxlength="${max}" rows="${kind === "note" ? 3 : 2}" placeholder="${yi(ph)}" aria-label="${yi(label)}">${yi(she.draft[kind])}</textarea>`
    + `<div class="she-ed-r"><span class="she-err" role="alert">${yi(she.msg[kind] || "")}</span><span class="she-n">${Array.from(she.draft[kind]).length}/${max}</span><button type="button" class="she-go" data-a="send">${kind === "note" ? "留下" : "发出"}</button></div></div>`;

  const sheRender = () => {
    const d = she.data, user = d && d.me, open = sheOpen();
    const b = shuDan.find(x => x.id === she.book);
    if (!b) return;
    // ① 读后感
    const real = d ? d.notes : [];
    const ai = real.length < 3 ? (b.du || []) : [];
    let h = (real.length || ai.length) ? `<p class="yao">听月读后</p>` : "";
    h += real.map(n => `<blockquote>${yi(n.body)}${sheMeta(n, "n")}</blockquote>`).join("");
    h += ai.map(t => `<blockquote class="ai">${yi(t)}<div class="she-m"><span>AI 整理</span></div></blockquote>`).join("");
    if (open && d) {
      const mine = real.some(n => n.mine);
      if (!user) h += `<p class="she-hint"><button type="button" class="she-link" data-a="login">读过这本？登录后留一句</button></p>`;
      else if (user.banned) h += `<p class="she-hint">这个账号暂时不能在书房发言</p>`;
      else if (!mine && !user.read) h += `<p class="she-hint"><button type="button" class="she-link" data-a="read">我读过这本</button><span>${d.readers ? `　已有 ${d.readers} 人读过` : ""}</span></p>`;
      else if (!mine) h += sheEditor("note", { ph: "读过之后，留一句你的感悟（6～140 字）", max: 140, label: "读后感" }) + `<p class="she-hint"><button type="button" class="she-link" data-a="unread">还没读过？点这里取消</button></p>`;
    } else if (open && she.failed) h += `<p class="she-hint">读者留言暂时没连上</p>`;
    $("xz-zhai").innerHTML = h; // 这一块始终显示（不切换 hidden）：隐藏的行不会参加升起动画，后来再出现就一直藏在遮罩下面
    // ② 讨论
    const tops = d ? d.comments : [];
    const all = tops.reduce((s, c) => s + 1 + c.replies.length, 0);
    let g = `<p class="yao">大家聊${all ? ` · ${all} 条` : ""}</p>`;
    if (open && d) {
      if (!user) g += `<p class="she-hint"><button type="button" class="she-link" data-a="login">登录后可以发言，一个账号全站通用</button></p>`;
      else if (!user.banned) g += sheEditor("comment", { ph: "聊聊你读到的……", max: 300, label: "发言" });
      if (tops.length > 1) g += `<div class="she-sort"><button type="button" data-a="sort" data-t="hot" aria-pressed="${she.sort === "hot"}">最热</button><button type="button" data-a="sort" data-t="new" aria-pressed="${she.sort === "new"}">最新</button></div>`;
      g += tops.map(c => `<div class="she-c">${sheMeta(c, "c").replace("<div class=\"she-m\">", "<div class=\"she-m she-who\">")}<p>${yi(c.body)}</p>`
        + (she.reply === c.id && user && !user.banned ? sheEditor("reply", { ph: `回复 ${c.nick}`, max: 300, label: "回复" }) : "")
        + c.replies.map(r => `<div class="she-r">${sheMeta(r, "c").replace("<div class=\"she-m\">", "<div class=\"she-m she-who\">")}<p>${yi(r.body)}</p></div>`).join("") + `</div>`).join("");
      if (!tops.length) g += `<p class="she-hint">还没有人说话，你来开个头</p>`;
    } else if (open && she.failed) g += `<p class="she-hint">讨论区暂时没连上</p>`;
    else if (!open) g += `<p class="she-hint">讨论区筹备中</p>`;
    $("xz-liao").innerHTML = g;
  };

  let sheSeq = 0;
  const sheLoad = async (keep) => {
    const my = ++sheSeq, id = she.book;
    try {
      const j = await sheCall(`list?book=${encodeURIComponent(id)}&sort=${she.sort}`);
      if (my !== sheSeq || id !== she.book) return;
      she.data = j; she.failed = false;
    } catch { if (my !== sheSeq) return; she.failed = true; if (!keep) she.data = null; }
    // 重画时保住正在写的字
    keepDraft(); sheRender(); sheFocus();
  };
  let wantFocus = null;
  const sheFocus = () => { if (!wantFocus) return; const t = document.querySelector(`.she-ed[data-k="${wantFocus}"] textarea`); wantFocus = null; t && t.focus({ preventScroll: true }); };
  const keepDraft = () => { document.querySelectorAll(".she-ed").forEach(e => { she.draft[e.dataset.k] = e.querySelector("textarea").value; }); };
  // 换一本书：先画 AI 整理的那几句（不等网络），再去拿真人的
  const sheFill = b => {
    she.book = b.id; she.data = null; she.failed = false; she.reply = null; she.msg = {}; she.draft = { note: "", comment: "", reply: "" };
    sheRender();
    sheLoad();
  };
  const sheNeedLogin = (why) => { window.TmId ? window.TmId.login(why) : null; };
  const sheTwice = (btn, hint, act) => { // 删除、举报：点两下才算
    if (btn.dataset.sure) { clearTimeout(+btn.dataset.sure); delete btn.dataset.sure; return act(); }
    const old = btn.textContent; btn.textContent = hint; btn.classList.add("sure");
    btn.dataset.sure = setTimeout(() => { btn.textContent = old; btn.classList.remove("sure"); delete btn.dataset.sure; }, 3000);
  };
  const sheClick = async ev => {
    const btn = ev.target.closest("button[data-a]");
    if (!btn || !she.book) return;
    const a = btn.dataset.a, t = btn.dataset.t, user = she.data && she.data.me;
    const run = async fn => { btn.disabled = true; try { await fn(); } catch (e) { const k = btn.closest(".she-ed")?.dataset.k; if (k) { she.msg[k] = e.message; const s = btn.closest(".she-ed").querySelector(".she-err"); if (s) s.textContent = e.message; } else { btn.textContent = e.message; } if (e.status === 401) sheNeedLogin("登录后才能这样做"); } finally { btn.disabled = false; } };
    if (a === "login") return sheNeedLogin("登录后就能在书房留言");
    if (a === "sort") { she.sort = t; keepDraft(); return sheLoad(true); }
    if (a === "reply") { keepDraft(); she.reply = she.reply === t ? null : t; she.draft.reply = ""; wantFocus = "reply"; sheRender(); return sheFocus(); }
    if (!user && a !== "login") return sheNeedLogin("登录后才能这样做");
    if (a === "read") return run(async () => { await sheCall("read", { book: she.book }); wantFocus = "note"; await sheLoad(true); });
    if (a === "unread") return run(async () => { await sheCall("read", { book: she.book, on: false }); await sheLoad(true); });
    if (a === "like") return run(async () => {
      const r = await sheCall("like", { target: t });
      btn.setAttribute("aria-pressed", r.liked); btn.textContent = `${r.liked ? "♥" : "♡"} 同感${r.likes ? " " + r.likes : ""}`;
    });
    if (a === "del") return sheTwice(btn, "再点一下删除", () => run(async () => { await sheCall(t[0] === "n" ? "note-del" : "comment-del", { id: t.slice(2) }); await sheLoad(true); }));
    if (a === "report") return sheTwice(btn, "再点一下举报", () => run(async () => { await sheCall("report", { target: t }); btn.textContent = "已举报"; btn.disabled = true; }));
    if (a === "send") {
      const ed = btn.closest(".she-ed"), k = ed.dataset.k, ta = ed.querySelector("textarea");
      she.msg[k] = ""; ed.querySelector(".she-err").textContent = "";
      return run(async () => {
        const body = k === "note" ? { book: she.book, body: ta.value } : { book: she.book, body: ta.value, ...(k === "reply" ? { parent: she.reply } : {}) };
        const r = await sheCall(k === "note" ? "note" : "comment", body);
        ta.value = ""; she.draft[k] = ""; if (k === "reply") she.reply = null; // 输入框里的字也要清，重画时会先把框里的字存回草稿
        await sheLoad(true);
        if (r.review) { const n = document.querySelector(".she-hint-ok") || document.createElement("p"); n.className = "she-hint she-hint-ok"; n.textContent = "收到了。机器拿不准，等我看一眼再上架。"; (k === "note" ? $("xz-zhai") : $("xz-liao")).append(n); }
      });
    }
  };
  $("xz-zhai").addEventListener("click", sheClick);
  $("xz-liao").addEventListener("click", sheClick);
  // 字数
  xiang.addEventListener("input", ev => { const ta = ev.target.closest(".she-ed textarea"); if (ta) ta.closest(".she-ed").querySelector(".she-n").textContent = `${Array.from(ta.value).length}/${ta.maxLength}`; });
  // 登录、退出之后，重新读一次（读后感里“我”的状态会变）
  window.addEventListener("tm-id", ev => { if (!she.book || !xiang.open) return; if (ev.detail.type === "login" || ev.detail.type === "logout" || ev.detail.type === "ready") { keepDraft(); sheLoad(true); sheRender(); } });
