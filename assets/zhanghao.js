/* 全站账号：一个登录，临听月各页（主站、书房、颐养、八字）都认。
   页面里只要加一行：<script src="assets/zhanghao.js" defer></script>（样式 zhanghao.css 一起引）。
   顶部导航里会自动出现“登录 / 我的”；别的页面想自己放按钮，在 script 标签上加 data-mount="manual"，再调用 TmId。

   window.TmId
     .state            { ready, open, user, ... }   open 为 false 表示账号还没对外开放，这时什么都不显示
     .login(reason)    弹出登录/注册（已登录则不弹）；reason 是一句“为什么要登录”
     .panel()          弹出“我的账号”（额度、邀请、改密码、改邮箱、条款、退出）
     .refresh()        重新读一次账号状态
     .onBuy            函数。设了以后，“买额度”按钮调它；没设就跳去八字站的买额度
   window 上会发 “tm-id” 事件：detail.type 是 ready / login / logout / update

   服务器在哪：八字站（bazi.tingmoon.com）就是同源；本机主站去连本机 8794 的 bazi-account；其余都连 id.tingmoon.com。
   登录凭证是 tingmoon.com 通用的 HttpOnly cookie，脚本读不到，也就偷不走。 */
(() => {
  if (window.TmId) return;
  const me = document.currentScript;
  const manual = me && me.dataset.mount === "manual";
  const host = location.hostname;
  // 本机：账号服务是 launch.json 里的 bazi-account（默认 8794）；端口被占用换了号，在控制台 localStorage.tmIdPort = "新端口" 再刷新
  let LOCAL_PORT = "8794"; try { LOCAL_PORT = localStorage.getItem("tmIdPort") || LOCAL_PORT; } catch {}
  const BASE = window.TM_ID_BASE != null ? window.TM_ID_BASE
    : /(^|\.)bazi(-cn)?\.tingmoon\.com$/.test(host) ? ""
    : /^(localhost|127\.0\.0\.1)$/.test(host) ? (location.port === LOCAL_PORT ? "" : `http://${host}:${LOCAL_PORT}`)
    : "https://id.tingmoon.com";
  const BAZI = /^(localhost|127\.0\.0\.1)$/.test(host) ? `http://${host}:${LOCAL_PORT}` : "https://bazi.tingmoon.com";
  const LEGAL = BAZI + "/legal"; // 不带 .html：Pages 会把 .html 跳转到干净网址，直接用干净的少一次跳转

  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, "");
      else n.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(k));
    return n;
  };

  const state = { ready: false, open: false, user: null, welcomeGift: false, notice: 0 };
  const subs = new Set();
  const emit = (type) => {
    for (const f of subs) { try { f(type); } catch {} }
    window.dispatchEvent(new CustomEvent("tm-id", { detail: { type, state } }));
  };

  const call = async (path, body) => {
    // 断网、服务器连不上时，fetch 自己抛出的是英文的 “Failed to fetch”，换成一句人话
    const res = await fetch(BASE + "/api/account/" + path, {
      credentials: "include",
      ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    }).catch(() => { throw new Error("网络不太好，过一会儿再试"); });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "网络不太好，过一会儿再试");
    return j;
  };

  // 书房的消息（回复、同感、通过审核、被折叠）：接口在同一台服务器的 /api/shelf
  const shelf = async (path, body) => {
    const res = await fetch(BASE + "/api/shelf/" + path, {
      credentials: "include",
      ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    }).catch(() => { throw new Error("网络不太好，过一会儿再试"); });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "网络不太好，过一会儿再试");
    return j;
  };
  // 点消息要去的主站书房：八字站（含本机的账号服务）上要写全网址，主站自己用相对地址
  const onBazi = /(^|\.)bazi(-cn)?\.tingmoon\.com$/.test(host) || (/^(localhost|127\.0\.0\.1)$/.test(host) && location.port === LOCAL_PORT);
  const MAIN = onBazi ? (/^(localhost|127\.0\.0\.1)$/.test(host) ? `http://${host}:8793` : "https://tingmoon.com") : "";

  // 上次读到的登录状态记在这台设备上（"1" 登录了、"0" 没登录），下次打开先按它显示按钮，不等服务器；读回来后再校正。
  // 这只是显示用的提示，真正的登录凭证是 HttpOnly cookie，由服务器判断
  const HINT = "tm-id-hint";
  const hintGet = () => { try { return localStorage.getItem(HINT); } catch { return null; } };
  const hintSet = (v) => { try { localStorage.setItem(HINT, v); } catch {} };
  let btn = null;
  // 角标：数字计数，BoardUI 徽标的做法（几条就写几；超过 99 写 99+），颜色是本站的朱，不另造颜色
  const badge = (n) => el("i", { class: "zh-dot", "aria-hidden": "true" }, n > 99 ? "99+" : String(n));
  const paintBtn = () => {
    if (!btn) return;
    const user = state.ready && !state.stale ? !!state.user : hintGet() === "1";
    btn.hidden = state.ready && !state.open;
    const n = user && state.ready && !state.stale ? state.notice : 0;
    btn.replaceChildren(user ? "我的" : "登录", ...(n > 0 ? [badge(n)] : []));
    btn.setAttribute("aria-label", user ? (n > 0 ? `我的账号，${n} 条新消息` : "我的账号") : "登录");
  };

  const YQ = "bazi-invite";
  const yqSaved = () => { try { return localStorage.getItem(YQ); } catch { return null; } };
  const yqClear = () => { try { localStorage.removeItem(YQ); } catch {} };

  let noticeAt = 0;
  async function loadNotice(force) {
    if (!state.user) { if (state.notice) { state.notice = 0; paintBtn(); emit("notice"); } return; }
    if (!force && Date.now() - noticeAt < 60000) return;
    noticeAt = Date.now();
    try {
      const j = await shelf("notice-count");
      if (j.unread !== state.notice) { state.notice = j.unread; paintBtn(); emit("notice"); }
    } catch {}
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") loadNotice(); });
  async function refresh(type = "update") {
    try {
      const j = await call("me");
      Object.assign(state, { ready: true, stale: false, open: !!j.open, user: j.user || null, welcomeGift: !!j.welcomeGift, packs: j.packs || null, costs: j.costs || null, support: j.support || null });
      hintSet(j.user ? "1" : "0");
    } catch { state.ready = true; state.stale = true; state.open = hintGet() !== null; } // 读不到时，按上次的样子留着按钮
    paintBtn();
    emit(type);
    loadNotice(true);
    return state;
  }

  // ---- 弹层外壳 ----
  let last = [innerWidth / 2, innerHeight / 2], current = null;
  addEventListener("pointerdown", (e) => { last = [e.clientX, e.clientY]; }, { capture: true, passive: true });
  const toast = (text) => {
    document.querySelector(".zh-note")?.remove();
    const n = el("div", { class: "zh-note", role: "status" }, text);
    document.body.append(n);
    setTimeout(() => n.remove(), 2800);
  };
  function close(instant) {
    const c = current;
    if (!c) return;
    current = null;
    document.removeEventListener("keydown", c.key, true);
    document.documentElement.style.overflow = c.overflow;
    const done = () => { c.mask.remove(); c.from?.isConnected && c.from.focus?.({ preventScroll: true }); };
    if (instant || matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
    c.mask.classList.add("out");
    setTimeout(done, 190);
  }
  function show(build, { wide = false, label = "" } = {}) {
    close(true);
    const card = el("div", { class: "zh-card" + (wide ? " wide" : ""), role: "dialog", "aria-modal": "true", "aria-label": label, tabindex: "-1" });
    const mask = el("div", { class: "zh-mask", onpointerdown: (e) => { if (e.target === mask) close(); } }, card);
    const x = el("button", { class: "zh-x", type: "button", "aria-label": "关闭", onclick: () => close() }, "×");
    const ctx = { card, close, set(...kids) { card.replaceChildren(x, ...kids.flat().filter(Boolean)); }, focus() { if (matchMedia("(hover: hover)").matches) card.querySelector("[data-first]")?.focus(); } };
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      const f = [...card.querySelectorAll("button, input, a[href], [tabindex]:not([tabindex='-1'])")].filter((n) => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    };
    current = { mask, key, from: document.activeElement, overflow: document.documentElement.style.overflow };
    document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", key, true);
    build(ctx);
    (document.querySelector("dialog[open]") || document.body).append(mask);
    const r = card.getBoundingClientRect();
    card.style.setProperty("--zh-ox", Math.max(0, Math.min(r.width, last[0] - r.left)) + "px");
    card.style.setProperty("--zh-oy", Math.max(0, Math.min(r.height, last[1] - r.top)) + "px");
    requestAnimationFrame(() => requestAnimationFrame(() => { mask.classList.add("on"); ctx.focus(); }));
    return ctx;
  }

  // ---- 小零件 ----
  const field = (label, input, extra) => el("label", {}, label, input, extra);
  const inp = (type, name, o = {}) => el("input", { type, name, required: true, autocomplete: o.ac, inputmode: o.mode, placeholder: o.ph, maxlength: o.max, "data-first": o.first, minlength: o.min });
  const errBox = () => el("p", { class: "zh-err", role: "alert", hidden: true });
  // 断网时，提示前面多一个会动的信号小图（样式在 zhanghao.css）
  const DUAN = '<svg class="lz-tu" viewBox="0 0 24 24" aria-hidden="true"><path class="h h3" d="M3.5 9.2a12.5 12.5 0 0 1 17 0"/><path class="h h2" d="M6.5 12.6a8.2 8.2 0 0 1 11 0"/><path class="h h1" d="M9.4 15.8a4 4 0 0 1 5.2 0"/><circle class="d" cx="12" cy="19" r="1.3"/><path class="xie" d="M4.5 4.5l15 15"/></svg>'.replace(/lz-/g, "zh-");
  const say = (box, msg) => {
    box.replaceChildren(); box.classList.remove("zh-duan");
    if (msg && !navigator.onLine) { box.classList.add("zh-duan"); box.insertAdjacentHTML("beforeend", DUAN); }
    box.append(msg || ""); box.hidden = !msg;
  };
  const guard = async (btn, box, fn) => {
    say(box, null); btn.disabled = true; btn.classList.add("zh-busy"); btn.setAttribute("aria-busy", "true");
    try { await fn(); } catch (e) { say(box, e.message); }
    btn.disabled = false; btn.classList.remove("zh-busy"); btn.removeAttribute("aria-busy");
  };
  // 发验证码按钮：60 秒内不能重发
  function codeButton(getEmail, box, extra = () => ({}), onSent) {
    const b = el("button", { class: "zh-b soft", type: "button" }, "发送验证码");
    let t = null;
    b.addEventListener("click", async () => {
      const email = getEmail();
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) { say(box, "先填一下邮箱"); return; }
      say(box, null); b.disabled = true; b.classList.add("zh-busy");
      try {
        await extra(email);
        b.classList.remove("zh-busy");
        onSent?.();
        let n = 60;
        b.textContent = `${n} 秒后重发`;
        t = setInterval(() => { n--; if (n <= 0) { clearInterval(t); b.disabled = false; b.textContent = "重新发送"; } else b.textContent = `${n} 秒后重发`; }, 1000);
      } catch (e) { say(box, e.message); b.disabled = false; b.classList.remove("zh-busy"); }
    });
    return b;
  }

  // ---- 登录 / 注册 / 重设密码 ----
  const TITLE = { login: "欢迎回来", register: "注册账号", reset: "重设密码" };
  function login(reason) {
    if (state.user) return panel();
    show((ctx) => {
      let mode = "login", sent = false;
      const draw = () => {
        const form = el("form", { class: "zh-f", novalidate: true });
        const email = inp("email", "email", { ac: "username", mode: "email", ph: "you@example.com", first: true });
        const err = errBox();
        const pass = inp("password", "password", { ac: mode === "login" ? "current-password" : "new-password", min: mode === "login" ? null : 8, max: 72 });
        const code = inp("text", "code", { ac: "one-time-code", mode: "numeric", max: 6, ph: "6 位数字" });
        const agree = el("input", { type: "checkbox", name: "agree" });
        const remember = el("input", { type: "checkbox", name: "remember", checked: true });
        form.append(field("邮箱", email));
        if (mode !== "login") {
          const send = codeButton(() => email.value.trim(), err, (e) => call("send-code", { email: e, purpose: mode === "reset" ? "reset" : "register" }), () => { sent = true; hint.hidden = false; });
          const hint = el("span", { class: "zh-ok", hidden: !sent }, mode === "reset"
            ? "已发送。没收到的话：先看垃圾邮件；这个邮箱如果没注册过，是不会发验证码的。"
            : "已发送。没收到的话：先看垃圾邮件；这个邮箱如果已经注册过，是不会发验证码的，请直接登录，或点“忘记密码”。");
          form.append(field("邮箱验证码", el("span", { class: "zh-code" }, code, send), hint));
        }
        form.append(field(mode === "reset" ? "新密码" : "密码", pass, mode !== "login" ? el("span", { class: "zh-ok" }, "至少 8 位") : null));
        if (mode === "login") form.append(el("div", { class: "zh-row" },
          el("label", { class: "zh-chk" }, remember, "记住我"),
          el("button", { class: "zh-lk", type: "button", onclick: () => { mode = "reset"; sent = false; paint(); } }, "忘记密码？")));
        if (mode === "register") form.append(el("label", { class: "zh-chk" }, agree,
          el("span", {}, "我已阅读并同意", el("a", { href: LEGAL, target: "_blank", rel: "noopener" }, "服务条款和隐私说明"), "。这是认识自己的工具，不作为医疗、投资、婚姻或重大决定的依据。")));
        form.append(err);
        const go = el("button", { class: "zh-b main", type: "submit" }, mode === "login" ? "登录" : mode === "register" ? "注册并登录" : "重设并登录");
        form.append(go);
        if (mode === "reset") form.append(el("button", { class: "zh-lk", type: "button", onclick: () => { mode = "login"; paint(); } }, "返回登录"));
        form.addEventListener("submit", (ev) => {
          ev.preventDefault();
          if (!email.value.trim()) return say(err, "填一下邮箱");
          if (mode !== "login" && !/^\d{6}$/.test(code.value.trim())) return say(err, "验证码是 6 位数字");
          if (!pass.value) return say(err, "填一下密码");
          if (mode !== "login" && (pass.value.length < 8 || pass.value.length > 72)) return say(err, "密码要 8 到 72 位");
          if (mode === "register" && !agree.checked) return say(err, "先勾选同意，才能注册");
          guard(go, err, async () => {
            const body = { email: email.value.trim(), password: pass.value };
            if (mode !== "login") body.code = code.value.trim();
            if (mode === "login") body.remember = remember.checked;
            if (mode === "register") { body.agree = true; body.invite = yqSaved(); }
            const res = await call(mode, body);
            if (mode === "register") yqClear();
            await refresh("login");
            ctx.close();
            toast(mode === "register" ? (res.gift ? "注册好了，已送你 1 次八字额度" : "注册好了") : mode === "reset" ? "密码改好了" : "登录好了");
          });
        });
        return form;
      };
      const paint = () => {
        const seg = mode === "reset" ? el("p", { class: "zh-cap", style: "margin:8px 0 14px" }, "往邮箱发一个验证码，再设一个新密码。")
          : el("div", { class: "zh-seg" },
            ...[["login", "登录"], ["register", "注册"]].map(([m, t]) => el("button", { type: "button", "aria-pressed": String(mode === m), onclick: () => { mode = m; sent = false; paint(); } }, t)));
        ctx.set(
          el("h2", {}, TITLE[mode]),
          reason && mode === "login" ? el("p", { class: "zh-cap" }, reason) : null,
          mode === "register" && state.welcomeGift ? el("p", { class: "zh-gift" }, "新账号送 1 次八字额度，注册后马上能用。") : null,
          seg, draw());
        ctx.focus();
      };
      paint();
    }, { label: "登录" });
  }

  // ---- 消息中心：参考 BoardUI 的通知中心——标题 + 未读数 + 全部已读，选项卡，按时间分组，每条有未读点，空状态 ----
  const dayKey = (iso) => { const d = new Date(iso), n = new Date(), s = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); const diff = Math.round((s(n) - s(d)) / 86400000); return diff <= 0 ? "今天" : diff === 1 ? "昨天" : "更早"; };
  const ago = (iso) => { const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 90 ? "刚刚" : s < 3600 ? Math.round(s / 60) + " 分钟前" : s < 86400 ? Math.round(s / 3600) + " 小时前" : s < 86400 * 30 ? Math.round(s / 86400) + " 天前" : iso.slice(0, 10); };
  const noticeText = (i) => {
    const what = i.target.startsWith("n:") ? "读后感" : "发言";
    if (i.kind === "reply") return `${i.from || "有人"} 回复了你`;
    if (i.kind === "like") return `${i.n > 1 ? i.n + " 人" : "有人"}对你的${what}表示同感`;
    if (i.kind === "pass") return `你的${what}已上架`;
    return `你的${what}被多人举报，先折叠了，我会看一下`;
  };
  function center() {
    show((ctx) => {
      let tab = "all", items = null, failed = "";
      const body = el("div", { class: "zh-nbody" });
      const mark = async (ids) => {
        try { const r = await shelf("notice-read", ids === "all" ? { all: true } : { id: ids }); state.notice = r.unread; paintBtn(); emit("notice"); } catch {}
      };
      const draw = () => {
        const un = items ? items.filter((i) => i.unread).length : 0;
        const shown = (items || []).filter((i) => tab === "all" || (tab === "reply" ? i.kind === "reply" : i.kind !== "reply"));
        const head = el("div", { class: "zh-nh" },
          el("span", { class: "zh-cap", style: "margin:0" }, items ? (un ? `${un} 条没看` : "都看过了") : ""),
          un ? el("button", { class: "zh-lk", type: "button", onclick: async () => { await mark("all"); items.forEach((i) => (i.unread = false)); draw(); } }, "全部已读") : null);
        const seg = el("div", { class: "zh-seg three", role: "tablist" }, ...[["all", "全部"], ["reply", "回复"], ["other", "其他"]].map(([k, t]) =>
          el("button", { type: "button", role: "tab", "aria-pressed": String(tab === k), onclick: () => { tab = k; draw(); } }, t)));
        const list = el("div", { class: "zh-nl" });
        if (failed) list.append(el("p", { class: "zh-ok", style: "padding:18px 0" }, failed));
        else if (!items) list.append(el("p", { class: "zh-ok", style: "padding:18px 0" }, "正在取消息…"));
        else if (!shown.length) list.append(el("p", { class: "zh-empty" }, tab === "reply" ? "还没有人回复你。" : "还没有消息。", el("br"), "有人回复你、对你的读后感表示同感，会出现在这里。"));
        else for (const g of ["今天", "昨天", "更早"]) {
          const rows = shown.filter((i) => dayKey(i.at) === g);
          if (!rows.length) continue;
          list.append(el("h3", { class: "zh-ng" }, g), ...rows.map((i) => el("a", {
            class: "zh-ni" + (i.unread ? " un" : ""), href: `${MAIN}/shufang#${encodeURIComponent(i.book)}`,
            onclick: () => { if (i.unread) mark(i.id); ctx.close(true); },
          }, el("i", { class: "d", "aria-hidden": "true" }),
            el("span", { class: "t" }, noticeText(i)),
            i.snip ? el("span", { class: "q" }, i.snip) : null,
            el("span", { class: "m" }, `${i.bookName ? "《" + i.bookName + "》 · " : ""}${ago(i.at)}`))));
        }
        body.replaceChildren(head, seg, list);
      };
      ctx.set(el("button", { class: "zh-lk zh-back", type: "button", onclick: () => panel() }, "← 我的账号"), el("h2", {}, "消息"), body);
      draw();
      shelf("notices").then((j) => { items = j.items; state.notice = j.unread; paintBtn(); emit("notice"); draw(); }).catch((e) => { failed = e.message; draw(); });
    }, { wide: true, label: "消息" });
  }

  // ---- 我的账号 ----
  const yuan = (n) => String(n);
  function panel() {
    if (!state.user) return login();
    show((ctx) => {
      const u = state.user, mem = u.member || {}, v = u.invite;
      const link = (code) => `${BAZI}/` + (code ? `?yq=${code}` : "");
      const sec = (title, ...kids) => el("section", { class: "zh-sec" }, el("h3", {}, title), ...kids);

      // 额度
      const buy = () => { if (typeof TmId.onBuy === "function") { ctx.close(); TmId.onBuy(); } else location.href = BAZI + "/?mai=1"; };
      const bal = sec("额度",
        el("div", { class: "zh-bal" },
          el("span", {}, "八字", el("b", {}, yuan(u.credits), el("em", {}, "次"))),
          mem.active ? el("span", {}, "会员积分", el("b", {}, yuan(mem.active.pointsLeft))) : null,
          u.pairCredits ? el("span", {}, "合盘", el("b", {}, yuan(u.pairCredits), el("em", {}, "段"))) : null),
        el("div", { class: "zh-acts", style: "margin-top:12px" }, el("button", { class: "zh-b", type: "button", onclick: buy }, "买额度 / 开会员")),
        u.pending ? el("p", { class: "zh-cap" }, "有一张没付完的订单，到“买额度”里继续。") : null);

      // 邀请
      let invite = null;
      if (v) {
        const have = Math.min(v.left, v.need), full = v.monthUsed >= v.monthMax;
        const tip = el("p", { class: "zh-ok", role: "status", style: "margin-top:8px", hidden: true });
        const say2 = (t) => { tip.textContent = t; tip.hidden = !t; };
        const acts = el("div", { class: "zh-acts" });
        if (v.canRedeem) acts.append(el("button", { class: "zh-b main", style: "width:auto", type: "button", onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { await call("invite-redeem", {}); await refresh(); say2("换好了，额度加了 1 次"); panel(); } catch (er) { say2(er.message); e.currentTarget.disabled = false; }
        } }, "换 1 次额度"));
        acts.append(el("button", { class: "zh-b", type: "button", onclick: async () => {
          try { await navigator.clipboard.writeText(`我在看白话命书，用大白话讲八字，有点准。你也来看看：${link(v.code)}`); say2("已复制，发给朋友就行"); }
          catch { say2("没复制成功，手动选中上面的链接吧"); }
        } }, "复制邀请"));
        invite = sec("邀请朋友",
          el("div", { class: "zh-prog", role: "img", "aria-label": `已有 ${have} 位，满 ${v.need} 位可换 1 次` },
            ...Array.from({ length: v.need }, (_, i) => el("i", { class: i < have ? "on" : "" })),
            el("span", {}, v.canRedeem ? "可以换 1 次额度了" : full ? "本月换满了，下月继续" : `再邀请 ${v.need - have} 位，换 1 次额度`)),
          el("p", { class: "zh-link" }, link(v.code)), acts, tip,
          el("p", { class: "zh-cap" }, `朋友用你的链接注册并验证邮箱才算，同一个邮箱只算一次。已邀请 ${v.total} 位，本月已换 ${v.monthUsed}/${v.monthMax} 次，没换完的人数留到下月。`));
      }

      // 账号设置：改密码、改邮箱
      const item = (title, sub, body) => {
        const it = el("div", { class: "zh-item" });
        const head = el("button", { class: "zh-head", type: "button", "aria-expanded": "false", onclick: () => {
          const o = it.classList.toggle("open"); head.setAttribute("aria-expanded", String(o));
          if (o) body.querySelector("input")?.focus({ preventScroll: false });
        } }, title, sub ? el("span", {}, sub) : null);
        it.append(head, el("div", { class: "zh-body" }, body));
        return it;
      };
      const pwForm = () => {
        const f = el("form", { class: "zh-f", novalidate: true }), err = errBox();
        const o = inp("password", "old", { ac: "current-password", max: 72 }), n = inp("password", "new", { ac: "new-password", max: 72, min: 8 });
        const go = el("button", { class: "zh-b main", type: "submit" }, "保存新密码");
        f.append(field("现在的密码", o), field("新密码", n, el("span", { class: "zh-ok" }, "至少 8 位。改好后，其他设备上的登录会退出。")), err, go);
        f.addEventListener("submit", (ev) => {
          ev.preventDefault();
          if (!o.value) return say(err, "填一下现在的密码");
          if (n.value.length < 8 || n.value.length > 72) return say(err, "新密码要 8 到 72 位");
          guard(go, err, async () => { await call("change-password", { old: o.value, password: n.value }); await refresh(); ctx.close(); toast("密码改好了，其他设备已退出"); });
        });
        return f;
      };
      const mailForm = () => {
        const f = el("form", { class: "zh-f", novalidate: true }), err = errBox();
        const e = inp("email", "email", { ac: "email", mode: "email", ph: "新邮箱" }), p = inp("password", "password", { ac: "current-password", max: 72 }), c = inp("text", "code", { ac: "one-time-code", mode: "numeric", max: 6, ph: "6 位数字" });
        const hint = el("span", { class: "zh-ok", hidden: true }, "已发到新邮箱。没收到的话：先看垃圾邮件；这个邮箱如果已被注册，是不会发验证码的。");
        const send = codeButton(() => e.value.trim(), err, async (em) => { if (!p.value) throw new Error("先填一下现在的密码"); await call("change-email-code", { email: em, password: p.value }); }, () => { hint.hidden = false; });
        const go = el("button", { class: "zh-b main", type: "submit" }, "保存新邮箱");
        f.append(field("新邮箱", e), field("现在的密码", p), field("新邮箱收到的验证码", el("span", { class: "zh-code" }, c, send), hint), err, go);
        f.addEventListener("submit", (ev) => {
          ev.preventDefault();
          if (!e.value.trim() || !p.value) return say(err, "新邮箱和现在的密码都要填");
          if (!/^\d{6}$/.test(c.value.trim())) return say(err, "验证码是 6 位数字");
          guard(go, err, async () => { await call("change-email", { email: e.value.trim(), code: c.value.trim(), password: p.value }); await refresh(); ctx.close(); toast("邮箱改好了"); });
        });
        return f;
      };
      const othersForm = () => {
        const box = el("div", { class: "zh-f" }), err = errBox();
        const go = el("button", { class: "zh-b main", type: "button" }, "退出其他设备");
        go.addEventListener("click", () => guard(go, err, async () => { const r = await call("logout-others", {}); ctx.close(); toast(r.count ? `已退出其他 ${r.count} 台设备` : "没有其他设备在登录"); }));
        box.append(el("p", { class: "zh-ok", style: "margin:0" }, "只保留当前这台设备的登录。别人拿着你的账号、或者你在别处忘了退出时用。"), err, go);
        return box;
      };
      const settings = sec("账号设置", el("div", { class: "zh-set" }, item("修改密码", "", pwForm()), item("修改邮箱", u.email, mailForm()), item("退出其他设备", "", othersForm())));

      const legal = sec("条款与隐私", el("div", { class: "zh-links" },
        el("a", { href: LEGAL, target: "_blank", rel: "noopener" }, "服务条款"),
        el("a", { href: LEGAL + "#privacy", target: "_blank", rel: "noopener" }, "隐私说明"),
        el("a", { href: LEGAL + "#refund", target: "_blank", rel: "noopener" }, "退款规则")),
        el("p", { class: "zh-cap" }, "排盘只在你的浏览器里算，出生信息不会上传；服务器只记邮箱、额度和你解锁过的命盘。"));

      const out = el("button", { class: "zh-b soft", type: "button", onclick: async (e) => {
        e.currentTarget.disabled = true;
        try { await call("logout", {}); } catch {}
        await refresh("logout"); ctx.close(); toast("已退出登录");
      } }, "退出登录");

      const msg = el("button", { class: "zh-msg", type: "button", onclick: () => center() }, el("span", {}, "消息"),
        state.notice > 0 ? badge(state.notice) : el("em", {}, "没有新的"));
      ctx.set(el("h2", {}, "我的账号"), el("p", { class: "zh-cap zh-who" }, u.email), msg, bal, invite, settings, legal,
        el("div", { class: "zh-foot" }, el("span", { class: "zh-cap", style: "margin:0" }, "临听月 · 全站通用的账号"), out));
    }, { wide: true, label: "我的账号" });
  }

  const TmId = { base: BASE, state, center, login, panel, refresh, onBuy: null, on: (f) => (subs.add(f), () => subs.delete(f)) };
  window.TmId = TmId;

  // ---- 导航里的按钮 ----
  const mount = () => {
    if (manual || btn) return;
    const nav = document.querySelector("header nav");
    if (!nav) return;
    btn = el("button", { class: "zh-btn", type: "button", hidden: true, onclick: async () => { if (!state.ready) await refresh("ready"); state.user ? panel() : login(); } }, "登录");
    const qie = nav.querySelector(".tm-qie");
    qie ? nav.insertBefore(btn, qie) : nav.append(btn);
    paintBtn();
  };
  const start = () => { mount(); refresh("ready"); };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
  // 在别的标签页登录或退出后，回到这一页时同步一次
  addEventListener("pageshow", (e) => { if (e.persisted) refresh(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && state.ready) refresh(); });
})();
