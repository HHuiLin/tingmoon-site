(() => {
  const dir = document.currentScript.src.replace(/[^/]*$/, "");
  const BEIJING_OFFSET_MS = 8 * 3600000;
  const beijingToday = () => new Date(Date.now() + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
  const TRACK_PX_PER_SEC = 36;
  const ready = fetch(dir + "hezuo.json", { cache: "no-cache" }).then((res) => (res.ok ? res.json() : {})).catch(() => ({}));
  const hasHttpsLinkAndName = (s) => /^https:\/\//.test(s.url) && s.name;
  const inPeriod = (s) => (!s.from || s.from <= beijingToday()) && (!s.to || s.to >= beijingToday());
  const active = (list = []) => list.filter((s) => hasHttpsLinkAndName(s) && inPeriod(s));
  const node = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? "" });
  const outLink = (cls, s) => Object.assign(node("a", cls), { href: s.url, target: "_blank", rel: "sponsored noopener" });

  const qian = (el, list) => {
    const track = el.querySelector(".hz-track"), view = el.querySelector(".hz-view");
    const item = (s) => {
      const a = outLink("", s);
      a.append(node("small", "", s.type || ""), node("b", "", `《${s.name}》`), node("span", "", s.text), node("em", "", "去看看 →"));
      return a;
    };
    const first = list.map(item), loopCopy = list.map(item);
    loopCopy.forEach((a) => { a.setAttribute("aria-hidden", "true"); a.tabIndex = -1; });
    track.replaceChildren(...first, ...loopCopy);
    el.classList.remove("hz-kong");
    el.removeAttribute("aria-hidden");
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", "合作");
    const fit = () => {
      const one = track.scrollWidth / 2, fitsWithoutScrolling = one <= view.clientWidth;
      el.classList.toggle("hz-jing", fitsWithoutScrolling);
      loopCopy.forEach((a) => { a.hidden = fitsWithoutScrolling; });
      track.style.setProperty("--hz-dur", `${one / TRACK_PX_PER_SEC}s`);
    };
    fit();
    new ResizeObserver(fit).observe(view);
  };

  const shuji = (el, [s]) => {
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
