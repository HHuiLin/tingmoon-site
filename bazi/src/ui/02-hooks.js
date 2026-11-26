const useLatest = (value) => {
  const ref = useRef(value);
  ref.current = value;
  return ref;
};
const elementOf = (target) => (target && typeof target === "object" && "current" in target ? target.current : target);

function useMedia(query) {
  const mq = matchMedia(query);
  const [hit, setHit] = useState(mq.matches);
  React.useEffect(() => {
    const f = (e) => setHit(e.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [query]);
  return hit;
}

function useListen(target, types, handler, { on = true, capture = false, passive } = {}) {
  const latest = useLatest(handler);
  const names = [].concat(types).join(" ");
  React.useEffect(() => {
    const el = elementOf(target);
    if (!on || !el) return;
    const fn = (e) => latest.current(e);
    const opts = { capture, passive };
    const list = names.split(" ");
    list.forEach((n) => el.addEventListener(n, fn, opts));
    return () => list.forEach((n) => el.removeEventListener(n, fn, opts));
  }, [target, names, on, capture, passive]);
}

function useBus(bus) {
  const [n, setN] = useState(0);
  React.useEffect(() => {
    const fn = () => setN((x) => x + 1);
    bus.add(fn);
    return () => bus.delete(fn);
  }, [bus]);
  return n;
}

function useSlot(slot, value, deps) {
  React.useEffect(() => {
    slot.current = value;
    return () => { if (slot.current === value) slot.current = null; };
  }, deps);
}

const NOTHING_YET = { value: undefined, error: undefined };
function useAsync(load, deps, { keep = false } = {}) {
  const [got, setGot] = useState(NOTHING_YET);
  const gen = useRef(0);
  React.useEffect(() => {
    const mine = ++gen.current;
    const alive = () => gen.current === mine;
    setGot((g) => (keep ? (g.error ? { value: g.value, error: undefined } : g) : NOTHING_YET));
    let run;
    try { run = Promise.resolve(load(alive)); } catch (e) { run = Promise.reject(e); }
    run.then(
      (value) => { if (alive()) setGot({ value, error: undefined }); },
      (error) => { if (alive()) setGot({ value: undefined, error }); },
    );
    return () => { if (gen.current === mine) gen.current++; };
  }, deps);
  return [got.value, got.error];
}

function useChartKey(chart, deps, { live = false } = {}) {
  const [key] = useAsync((alive) => chart && chartKeyOf(chart).then((k) => {
    if (live && alive()) setLiveKey(k);
    return k;
  }), deps, { keep: !!chart });
  return key || null;
}

function usePersist(save, deps) {
  const latest = useLatest(save);
  React.useEffect(() => { latest.current(); }, deps);
}

function useMount(fn) {
  const latest = useLatest(fn);
  React.useEffect(() => { latest.current(); }, []);
}

function useWhenTrue(cond, fn) {
  const latest = useLatest(fn);
  React.useEffect(() => { if (cond) latest.current(); }, [!!cond]);
}

function useResetWhen(value, reset) {
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    reset(seen);
  }
}

function useTimeout(fn, ms, trigger) {
  const latest = useLatest(fn);
  React.useEffect(() => {
    if (!trigger) return;
    const t = setTimeout(() => latest.current(), ms);
    return () => clearTimeout(t);
  }, [trigger, ms]);
}

function useEvery(fn, ms, on) {
  const latest = useLatest(fn);
  React.useEffect(() => {
    if (!on) return;
    let live = true;
    const alive = () => live;
    const run = () => latest.current(alive);
    run();
    const t = setInterval(run, ms);
    return () => { live = false; clearInterval(t); };
  }, [on, ms]);
}

function useScrollIntoView(target, trigger, options, { nextFrame = false } = {}) {
  const latest = useLatest(target);
  React.useEffect(() => {
    if (!trigger) return;
    const scroll = () => {
      const t = latest.current;
      (typeof t === "function" ? t() : elementOf(t))?.scrollIntoView(options);
    };
    if (!nextFrame) { scroll(); return; }
    const frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [trigger]);
}

function usePageScroll(page, scrollOf, sectionOf) {
  React.useLayoutEffect(() => {
    const part = sectionOf[location.hash] && document.getElementById(sectionOf[location.hash]);
    if (!part) { scrollTo({ top: scrollOf.current[page] || 0 }); return; }
    const align = () => part.scrollIntoView({ block: "start" });
    align();
    const ro = new ResizeObserver(align);
    ro.observe(part.parentElement);
    const quit = ["wheel", "touchstart", "keydown"];
    const stop = () => { ro.disconnect(); quit.forEach((e) => removeEventListener(e, stop)); };
    quit.forEach((e) => addEventListener(e, stop, { passive: true }));
    const t = setTimeout(stop, 2000);
    return () => { clearTimeout(t); stop(); };
  }, [page]);
}

function useJumpToTitle(wanted, page, data) {
  React.useLayoutEffect(() => {
    if (!wanted.current) return;
    if (page !== "main") { wanted.current = false; return; }
    const title = document.querySelector("main .page:not([hidden]) .sum-title");
    if (!title) return;
    wanted.current = false;
    title.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [data, page]);
}

function useBootShapeSaver(deps) {
  React.useEffect(() => {
    let t = 0;
    const saveBootShape = () => {
      const side = document.querySelector(".side");
      const main = document.querySelector("main");
      if (!side || !main) return;
      const measureBlocks = (nodes) => {
        const list = [...nodes];
        if (!list.length) return [];
        const top = list[0].parentElement.getBoundingClientRect().top;
        const out = [];
        for (const el of list) {
          const r = el.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          if (r.top - top > 760) break;
          out.push({ w: Math.round(r.width), h: Math.round(Math.min(r.height, 360)) });
          if (out.length >= 6) break;
        }
        return out;
      };
      const pageEl = main.querySelector(".page:not([hidden])");
      const cols = [
        measureBlocks(side.children),
        measureBlocks(pageEl ? pageEl.querySelectorAll(":scope > section") : main.querySelectorAll(":scope > .foot")),
      ];
      if (!cols[0].length) return;
      try { localStorage.setItem("bazi-boot-shape", JSON.stringify({ w: Math.round(innerWidth), cols })); } catch {}
    };
    const saveBootShapeSoon = () => { clearTimeout(t); t = setTimeout(saveBootShape, 400); };
    saveBootShapeSoon();
    addEventListener("pagehide", saveBootShape);
    addEventListener("resize", saveBootShapeSoon);
    return () => { clearTimeout(t); removeEventListener("pagehide", saveBootShape); removeEventListener("resize", saveBootShapeSoon); };
  }, deps);
}

function useReadingSpot({ ready, root, line, nav, storeKey, onSection }, deps) {
  const latest = useLatest(onSection);
  React.useEffect(() => {
    if (!ready) return;
    const el = root.current;
    const secs = [...el.querySelectorAll(".lb-sec")];
    const io = new IntersectionObserver((list) => {
      const hit = list.find((e) => e.isIntersecting);
      if (!hit || !el.offsetParent) return;
      latest.current(hit.target.id);
      try { localStorage.setItem(storeKey, hit.target.id); } catch {}
    }, { rootMargin: "-30% 0px -65% 0px" });
    secs.forEach((s) => io.observe(s));
    let raf = 0;
    const paint = () => {
      raf = 0;
      if (!el.offsetParent || !line.current) return;
      const r = el.getBoundingClientRect();
      line.current.style.transform = `scaleX(${Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)))})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const seat = () => { if (nav.current) nav.current.style.top = `${document.querySelector(".bar")?.offsetHeight || 0}px`; onScroll(); };
    const barBox = new ResizeObserver(seat);
    const barEl = document.querySelector(".bar");
    if (barEl) barBox.observe(barEl);
    seat();
    addEventListener("scroll", onScroll, { passive: true });
    let saved = null;
    try { saved = localStorage.getItem(storeKey); } catch {}
    if (saved && el.offsetParent && scrollY < 200) document.getElementById(saved)?.scrollIntoView({ block: "start" });
    return () => { io.disconnect(); cancelAnimationFrame(raf); removeEventListener("scroll", onScroll); barBox.disconnect(); };
  }, deps);
}
