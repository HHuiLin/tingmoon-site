/* 合作位：首页的题签条（data-hezuo="qian"）和书房卡片里的书脊（data-hezuo="shuji"），内容在 hezuo.json。
   页面里先写好“没有合作”的样子（带 hz-kong，样式里整条隐藏）；这个脚本读到在期的合作，才把内容放进去、去掉 hz-kong。
   读不到 hezuo.json、或没有这个脚本时，页面上照样有那两处淡淡的位置，不会空白也不会出错。 */
(() => {
  const dir = document.currentScript.src.replace(/[^/]*$/, "");
  const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); // 北京时间的今天
  const SPEED = 36; // 题签条每秒走多少像素：速度按内容长度算，条目多了也不会变快
  const ready = fetch(dir + "hezuo.json", { cache: "no-cache" }).then((res) => (res.ok ? res.json() : {})).catch(() => ({}));
  // 链接不是 https:// 开头、没写名称的，当作没有，不显示
  const active = (list = []) => list.filter((s) => /^https:\/\//.test(s.url) && s.name
    && (!s.from || s.from <= today()) && (!s.to || s.to >= today()));
  const node = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? "" });
  const outLink = (cls, s) => Object.assign(node("a", cls), { href: s.url, target: "_blank", rel: "sponsored noopener" });

  // 题签条：条目复制一份是为了无缝循环，复制的那份对键盘和读屏隐藏；一份就放得下的时候不滚
  const qian = (el, list) => {
    const track = el.querySelector(".hz-track"), view = el.querySelector(".hz-view");
    const item = (s) => {
      const a = outLink("", s);
      a.append(node("small", "", s.type || ""), node("b", "", `《${s.name}》`), node("span", "", s.text), node("em", "", "去看看 →"));
      return a;
    };
    const first = list.map(item), copy = list.map(item);
    copy.forEach((a) => { a.setAttribute("aria-hidden", "true"); a.tabIndex = -1; });
    track.replaceChildren(...first, ...copy);
    el.classList.remove("hz-kong");
    el.removeAttribute("aria-hidden");
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", "合作");
    const fit = () => {
      const one = track.scrollWidth / 2, still = one <= view.clientWidth;
      el.classList.toggle("hz-jing", still);
      copy.forEach((a) => { a.hidden = still; });
      track.style.setProperty("--hz-dur", `${one / SPEED}s`);
    };
    fit();
    new ResizeObserver(fit).observe(view);
  };

  // 书脊：只放在期的第一条。没有内容时保持淡淡的空书脊（不是链接）
  const shuji = (el, list) => {
    const s = list[0];
    const a = outLink("hz-ji", s);
    a.setAttribute("aria-label", `合作：${s.type || ""}《${s.name}》，去看看`);
    const pop = node("span", "hz-pop");
    pop.append(node("i", "", `合作 · ${s.type || ""}`), node("b", "", `《${s.name}》`), node("span", "", s.text), node("em", "", "去看看 →"));
    a.append(node("span", "hz-yin", "合作"), node("span", "hz-ming", s.name), pop);
    el.replaceWith(a);
  };

  const FILL = { qian, shuji };
  ready.then((data) => {
    document.querySelectorAll("[data-hezuo]").forEach((el) => {
      const kind = el.dataset.hezuo, list = active(data[kind]);
      if (list.length) FILL[kind](el, list);
    });
  });
})();
