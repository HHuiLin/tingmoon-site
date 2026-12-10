<script>
  import { onMount } from "svelte";
  import SiteHeader from "../../shared/components/SiteHeader.svelte";
  import SiteFooter from "../../shared/components/SiteFooter.svelte";
  import SlowNavBar from "../../shared/components/SlowNavBar.svelte";
  import LiveAnnouncer from "../../shared/components/LiveAnnouncer.svelte";
  import SolarGlowStage from "../components/SolarGlowStage.svelte";
  import WaterHero from "../components/WaterHero.svelte";
  import TermHorizon from "../components/TermHorizon.svelte";
  import PillarsFrame from "../components/PillarsFrame.svelte";
  import DiptychStage from "../components/DiptychStage.svelte";
  import AboutSection from "../components/AboutSection.svelte";
  import { BRAND } from "../../shared/lib/brand.js";
  import { getSolarSnapshot } from "../lib/solar.js";
  import { SSR_DEFAULT_MINUTE, getShichenSnapshot } from "../lib/shichen.js";
  import { cardShadow, skyState, textShadow, waterSky } from "../lib/sky-light.js";
  import { glintPoint, lightVec, waterLayout } from "../lib/water-geometry.js";
  import { stoneRgb, waterDay } from "../../shared/lib/sky-clock.js";
  import { checkReturnVisit } from "../lib/visit.js";
  import { installCopyGuard } from "../../shared/lib/copy-guard.js";
  import { isReducedMotion, watchReducedMotion } from "../../shared/lib/reduced-motion.js";
  import { BAZI_HREF } from "../../shared/lib/env.js";
  import { announce } from "../../shared/lib/clipboard.js";
  import Icon from "../../shared/ui/Icon.svelte";

  let { data, buildYmd } = $props();

  let currentYmd = $state(buildYmd);
  let liveMinute = $state(SSR_DEFAULT_MINUTE);
  let previewMinute = $state(null);
  let returnNotice = $state(null);
  let scrollProgress = $state(0);
  let heroVisible = $state(true);
  let darkTheme = $state(typeof document !== "undefined" && document.documentElement.dataset.theme === "dark");
  let themeMode = $state(typeof document !== "undefined" ? document.documentElement.dataset.themeMode || "sky" : "sky");
  let clockReady = $state(false);
  let soundOn = $state(false);
  const baziUrl = BAZI_HREF;
  let heroSectionEl = $state(null);
  let heroW = $state(0);
  let heroH = $state(0);
  let rowEl = $state(null);
  let rowBottom = $state(0);
  let waterHero = $state(null);

  let audioCtrl = null;
  let fixture = null;
  let sceneMode = $state("auto");
  let audioBootId = 0;

  const solar = $derived(getSolarSnapshot(currentYmd, data.jieqi));
  const activeMinute = $derived(previewMinute ?? liveMinute);
  const isPreviewing = $derived(previewMinute !== null);
  const shichen = $derived(getShichenSnapshot(activeMinute, solar));
  const today = $derived(currentYmd.split("-").map(Number));
  const liveSky = $derived(skyState(today[0], today[1], today[2], liveMinute));
  const stone = $derived(stoneRgb(themeMode, darkTheme, liveSky.sunAlt, liveMinute < 720));
  const layout = $derived(waterLayout(heroW, heroH, rowBottom));
  const activeSky = $derived(skyState(today[0], today[1], today[2], activeMinute));
  const glint = $derived(glintPoint(layout, activeMinute, activeSky.sunAlt));
  const light = $derived(lightVec(layout, glint));
  const liveWaterDay = $derived(waterDay(themeMode, today[0], today[1], today[2], liveMinute));
  const liveWaterSky = $derived(waterSky(themeMode, liveSky.sunAlt));
  const shadowKey = $derived(`${solar.dateText}|${returnNotice?.count ?? ""}|${clockReady}`);
  const heroShadowStyle = $derived.by(() => {
    const t = textShadow(activeSky, light, darkTheme);
    return `--tx: ${t.tx.toFixed(1)}px; --ty: ${t.ty.toFixed(1)}px; --tblur: ${t.blur}px; --tshadow: ${t.color}`;
  });

  const yiyangItem = $derived.by(() => {
    const row = data.yiyang.jq.find((r) => r[0] === solar.termName) || data.yiyang.jq[0];
    const [term, category, quote, source, title] = row;
    const layer = data.yiyang.ceng[category] || "身";
    const baihua = data.yiyang.baihua[term] || "";
    return { term, category, layer, quote, source, title, baihua };
  });

  function readNowClock() {
    const now = new Date();
    if (fixture) {
      liveMinute = fixture.minute ?? liveMinute;
      return now;
    }
    const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (ymd !== currentYmd) currentYmd = ymd;
    liveMinute = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    return now;
  }

  function readDialFixture() {
    const q = new URLSearchParams(window.location.search);
    const shike = q.get("shike");
    const scene = q.get("scene");
    const date = q.get("date");
    if (!shike && !scene && !date) return null;
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) currentYmd = date;
    let minute = null;
    if (shike === "dusk") {
      minute = getShichenSnapshot(0, solar).kinematics.sunsetMin + 20;
    } else if (shike && /^\d{4}$/.test(shike)) {
      minute = Number(shike.slice(0, 2)) * 60 + Number(shike.slice(2));
    }
    return { minute, scene };
  }

  function handleScrubMinute(nextMinute) {
    previewMinute = nextMinute;
  }

  function handleResetNow() {
    previewMinute = null;
    readNowClock();
  }

  function handleCrossShichen(shichenIdx, speed) {
    audioCtrl?.strikeChime(shichenIdx, speed);
  }

  function handleCrossKe(speed) {
    audioCtrl?.tickKe(speed);
  }

  async function toggleSound() {
    if (soundOn || audioCtrl) {
      audioBootId += 1;
      audioCtrl?.destroy();
      audioCtrl = null;
      soundOn = false;
      announce("时辰声景已关闭");
      return;
    }

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      announce("当前浏览器不支持声景合成");
      return;
    }

    const bootId = ++audioBootId;
    let ctx;
    try {
      ctx = new AudioCtor();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {
      return;
    }

    soundOn = true;
    announce("时辰声景已开启");

    try {
      const { createShichenAudio } = await import("../lib/shichen-audio.js");
      if (bootId !== audioBootId || !soundOn) {
        ctx.close().catch(() => {});
        return;
      }
      audioCtrl = createShichenAudio(ctx, {
        minute: activeMinute,
        daylight: shichen.daylight,
      });
      audioCtrl.strikeChime(shichen.index, 220);
    } catch {
      soundOn = false;
      ctx.close().catch(() => {});
    }
  }

  let writtenStone = "";
  let writtenDay = "";
  $effect(() => {
    if (!clockReady) return;
    const nextStone = stone.join(" ");
    const nextDay = liveWaterDay.toFixed(3);
    const root = document.documentElement.style;
    if (nextStone !== writtenStone) root.setProperty("--water-stone", (writtenStone = nextStone));
    if (nextDay !== writtenDay) root.setProperty("--water-day", (writtenDay = nextDay));
  });

  const halfPx = (v) => Math.round(v * 2) / 2;
  let writtenShadow = "";
  $effect(() => {
    if (!clockReady) return;
    const c = cardShadow(activeSky, light);
    const dx = halfPx(c.dx);
    const dy = halfPx(c.dy);
    const [sm, md] = darkTheme ? ["10px rgba(0,0,0,0.28)", "36px rgba(0,0,0,0.42)"] : ["10px rgba(24,26,28,0.05)", "32px rgba(24,26,28,0.08)"];
    const next = `${dx}px ${dy}px ${sm}|${2 * dx}px ${2 * dy + 8}px ${md}`;
    if (next === writtenShadow) return;
    writtenShadow = next;
    const [a, b] = next.split("|");
    const root = document.documentElement.style;
    root.setProperty("--shadow-sm", a);
    root.setProperty("--shadow-md", b);
  });

  $effect(() => {
    if (!audioCtrl) return;
    audioCtrl.setClock({
      minute: activeMinute,
      daylight: shichen.daylight,
    });
  });

  onMount(() => {
    if (__DIAL_FIXTURE__) {
      fixture = readDialFixture();
      if (fixture?.scene === "gl" || fixture?.scene === "static") sceneMode = fixture.scene;
    }
    const now = readNowClock();
    clockReady = true;

    returnNotice = checkReturnVisit(data.gengxin, data.jieqi, now);

    const stopCopyGuard = installCopyGuard();

    const clockTimer = window.setInterval(() => {
      if (!document.hidden) readNowClock();
    }, 30000);

    const onVisibility = () => {
      if (!document.hidden) readNowClock();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onThemeChange = (e) => {
      darkTheme = e.detail?.resolved
        ? e.detail.resolved === "dark"
        : document.documentElement.dataset.theme === "dark";
      themeMode = e.detail?.mode || document.documentElement.dataset.themeMode || "sky";
    };
    window.addEventListener("tm-theme-change", onThemeChange);

    let reduced = isReducedMotion();
    const unwatchReduce = watchReducedMotion((next) => {
      reduced = next;
      if (reduced) scrollProgress = 0;
    });

    let maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    let raf = 0;

    const recalcBounds = () => {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };

    const readScroll = () => {
      raf = 0;
      if (reduced) return;
      const y = window.scrollY || 0;
      scrollProgress = Math.max(0, Math.min(1, y / maxScroll));
    };

    const onScroll = () => {
      if (reduced || raf) return;
      raf = requestAnimationFrame(readScroll);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", recalcBounds, { passive: true });

    const measureRow = () => {
      if (!rowEl || !heroSectionEl) return;
      const text = [...rowEl.children].filter((el) => !el.classList.contains("time-back"));
      rowBottom = Math.max(...text.map((el) => el.getBoundingClientRect().bottom)) - heroSectionEl.getBoundingClientRect().top;
    };
    const rowObserver = "ResizeObserver" in window ? new ResizeObserver(measureRow) : null;
    if (rowObserver && rowEl && heroSectionEl) {
      rowObserver.observe(rowEl);
      rowObserver.observe(rowEl.parentElement);
      rowObserver.observe(heroSectionEl);
    }

    let heroObserver = null;
    let headerObserver = null;
    if ("IntersectionObserver" in window && heroSectionEl) {
      const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
      headerObserver = new IntersectionObserver(
        (entries) => {
          document.documentElement.toggleAttribute("data-over-water", Boolean(entries[0]?.isIntersecting));
        },
        { rootMargin: `-${headerH}px 0px 0px 0px` }
      );
      headerObserver.observe(heroSectionEl);
      heroObserver = new IntersectionObserver(
        (entries) => {
          heroVisible = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.04 }
      );
      heroObserver.observe(heroSectionEl);
    }

    return () => {
      audioBootId += 1;
      audioCtrl?.destroy();
      audioCtrl = null;
      clearInterval(clockTimer);
      heroObserver?.disconnect();
      headerObserver?.disconnect();
      document.documentElement.removeAttribute("data-over-water");
      rowObserver?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("tm-theme-change", onThemeChange);
      stopCopyGuard();
      unwatchReduce();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", recalcBounds);
      if (raf) cancelAnimationFrame(raf);
    };
  });
</script>

<a class="skip-link" href="#main-content">跳到主要内容</a>
<LiveAnnouncer />
<SlowNavBar />
<SolarGlowStage
  lightRgb={activeSky.lightRgb}
  {light}
  lightI={activeSky.lightI}
  {scrollProgress}
  {soundOn}
  onToggleSound={toggleSound}
/>

<div class="page-shell">
  <SiteHeader current="home" />

  <main id="main-content" class="landing-main">
    <section
      bind:this={heroSectionEl}
      bind:clientWidth={heroW}
      bind:clientHeight={heroH}
      class="hero-act"
      style={heroShadowStyle}
      aria-label={BRAND}
    >
      <WaterHero
        bind:this={waterHero}
        heroEl={heroSectionEl}
        {layout}
        {glint}
        {light}
        {shichen}
        {liveMinute}
        {isPreviewing}
        {heroVisible}
        {sceneMode}
        mode={themeMode}
        waterDay={liveWaterDay}
        waterSky={liveWaterSky}
        {stone}
        sky={activeSky}
        {shadowKey}
        onScrubMinute={handleScrubMinute}
        onCrossShichen={handleCrossShichen}
        onCrossKe={handleCrossKe}
        onResetNow={handleResetNow}
      />
      <div class="hero-inner">
        <div class="hero-copy">
          <div class="status-slot">
            {#if returnNotice}
              <a
                class="return-slip pressable"
                href={returnNotice.count > 1 || !returnNotice.first.dizhi ? "/gengxin" : returnNotice.first.dizhi}
                data-nav-label={returnNotice.first.ti}
              >
                <span class="slip-dot" aria-hidden="true"></span>
                <span class="slip-text" data-water-shadow="text">
                  {returnNotice.elapsedText}，添了 {returnNotice.count} 样 · {returnNotice.first.ti}
                </span>
                <span class="slip-arrow" aria-hidden="true">
                  <Icon name="arrow-right" size={15} />
                </span>
              </a>
            {:else}
              <p class="date-line num" data-water-shadow="text">
                <span>{solar.dateText}</span>
                <span class="sep" aria-hidden="true">·</span>
                <span>{solar.ganzhiDay}日</span>
              </p>
            {/if}
          </div>

          <div class="title-group">
            <h1 class="hero-title serif" data-water-shadow="text">{BRAND}</h1>
            <p class="hero-coord num" data-water-shadow="text">
              <strong class="coord-term serif">{solar.termName}</strong>
              <span>第 {solar.dayInTerm} 天</span>
              <span class="sep" aria-hidden="true">·</span>
              <span>{solar.currentPentad}</span>
              <span class="sep hide-xs" aria-hidden="true">·</span>
              <span class="hide-xs">距{solar.nextTermName} {solar.daysUntilNext} 天</span>
            </p>
          </div>

          <p class="hero-time num" class:is-ready={clockReady} data-water-row bind:this={rowEl}>
            <span class="serif">{shichen.label} · {shichen.ancient}</span>
            <span>{shichen.hourGanzhi}时 · {shichen.keLabel}</span>
            <span>{shichen.clockText}</span>
            <button type="button" class="time-back pressable" class:is-idle={!isPreviewing} inert={!isPreviewing} onclick={() => waterHero?.returnToNow()}>
              <Icon name="compass" size={15} /><span>回到此刻</span>
            </button>
          </p>

          <nav class="portal-list" aria-label="核心去处">
            <a class="portal-row is-bazi pressable" href={baziUrl} data-nav-label="白话命书">
              <span class="portal-bar" aria-hidden="true"></span>
              <span class="portal-ico" aria-hidden="true" data-water-shadow="box">
                <Icon name="pillars-grid" size={22} />
              </span>
              <span class="portal-meta">
                <span class="portal-name serif" data-water-shadow="text">白话命书</span>
                <span class="portal-note" data-water-shadow="text">八字排盘、大运流年、合盘</span>
              </span>
              <span class="portal-go" aria-hidden="true">
                <Icon name="arrow-right" size={16} />
              </span>
            </a>

            <a class="portal-row is-shufang pressable" href="/shufang" data-nav-label="书房">
              <span class="portal-bar" aria-hidden="true"></span>
              <span class="portal-ico" aria-hidden="true" data-water-shadow="box">
                <Icon name="book-open" size={22} />
              </span>
              <span class="portal-meta">
                <span class="portal-name serif" data-water-shadow="text">书房</span>
                <span class="portal-note num" data-water-shadow="text">案头与书架，共 {data.shufang.total} 本</span>
              </span>
              <span class="portal-go" aria-hidden="true">
                <Icon name="arrow-right" size={16} />
              </span>
            </a>

            <a class="portal-row is-yiyang pressable" href="/yiyang#dangling-qu" data-nav-label="颐养">
              <span class="portal-bar" aria-hidden="true"></span>
              <span class="portal-ico" aria-hidden="true" data-water-shadow="box">
                <Icon name="leaf-season" size={22} />
              </span>
              <span class="portal-meta">
                <span class="portal-name serif" data-water-shadow="text">颐养</span>
                <span class="portal-note" data-water-shadow="text">{solar.termName}当令 · {yiyangItem.title}</span>
              </span>
              <span class="portal-go" aria-hidden="true">
                <Icon name="arrow-right" size={16} />
              </span>
            </a>
          </nav>
        </div>
      </div>
    </section>

    <TermHorizon {solar} />
    <PillarsFrame />
    <DiptychStage {yiyangItem} deskBooks={data.shufang.desk} totalBooks={data.shufang.total} />
    <AboutSection />
  </main>

  <SiteFooter channel={data.channel} />
</div>

<style>
  :global(:root) {
    --water-stone: 246 244 239;
    --water-day: 1;
  }

  :global(:root[data-page="landing"][data-theme]) {
    --bg: rgb(var(--water-stone));
    --surface-overlay: rgb(var(--water-stone) / 0.94);
  }

  :global(:root[data-page="landing"][data-over-water] .site-header) {
    background: transparent;
    border-bottom-color: transparent;
  }

  :global(.water-hero[data-water="static"]) ~ .hero-inner [data-water-shadow="text"] {
    text-shadow: var(--tx) var(--ty) var(--tblur) var(--tshadow);
  }

  .page-shell {
    position: relative;
    z-index: 1;
    min-height: 100svh;
    display: flex;
    flex-direction: column;
  }

  .landing-main {
    flex: 1;
  }

  .hero-act {
    position: relative;
    z-index: 2;
    height: max(560px, 100svh);
    margin-top: calc(-1 * var(--header-h));
    overflow: clip;
  }

  .hero-inner {
    position: absolute;
    left: max(40px, 7vw);
    top: 17%;
    width: min(430px, 38vw);
    pointer-events: none;
  }

  .hero-inner a,
  .hero-inner button {
    pointer-events: auto;
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .status-slot {
    min-height: 36px;
    display: flex;
    align-items: center;
  }

  .date-line {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    letter-spacing: 0.1em;
    color: var(--ink-2);
  }

  .sep {
    opacity: 0.45;
  }

  .return-slip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    max-width: 100%;
    padding: 6px 14px;
    border-radius: var(--r-full);
    background: var(--surface);
    border: 1px solid var(--accent-line);
    color: var(--ink);
    font-size: 13px;
    box-shadow: var(--shadow-sm);
    animation: slip-in var(--dur-enter) var(--ease-enter);
  }

  @keyframes slip-in {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .slip-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    flex: none;
  }

  .slip-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .slip-arrow {
    color: var(--accent);
    flex: none;
  }

  .title-group {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .hero-title {
    font-size: clamp(44px, 5.6vw, 68px);
    font-weight: 500;
    letter-spacing: 0.26em;
    line-height: 1.1;
    color: var(--ink);
    margin-right: -0.26em;
  }

  .hero-coord {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
    font-size: 15px;
    color: var(--ink-2);
    letter-spacing: 0.06em;
  }

  .coord-term {
    font-size: 18px;
    font-weight: 500;
    color: var(--accent);
    letter-spacing: 0.14em;
  }

  .hero-time {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    font-size: 14px;
    letter-spacing: 0.08em;
    color: var(--ink-2);
    visibility: hidden;
  }

  .hero-time.is-ready {
    visibility: visible;
  }

  .hero-time .serif {
    font-size: 18px;
    letter-spacing: 0.14em;
    color: var(--ink);
  }

  .time-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 14px;
    border-radius: var(--r-full);
    background: var(--surface);
    border: 1px solid var(--accent-line);
    color: var(--accent);
    font-size: 13px;
    letter-spacing: 0.08em;
    box-shadow: var(--shadow-sm);
    white-space: nowrap;
  }

  .time-back.is-idle {
    visibility: hidden;
  }

  .portal-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
    max-width: 460px;
  }

  .portal-row {
    display: grid;
    grid-template-columns: 3px 22px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    min-height: 66px;
    padding: 12px 10px 12px 0;
    border-bottom: 1px solid var(--line);
    color: var(--ink);
  }

  .portal-ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ink-3);
    transition: color var(--dur-fast) var(--ease-move);
  }

  .portal-row.is-bazi .portal-ico {
    color: var(--accent);
  }

  .portal-row.is-shufang .portal-ico {
    color: var(--accent-study);
  }

  .portal-row.is-yiyang .portal-ico {
    color: var(--accent-sky);
  }

  .portal-bar {
    width: 3px;
    height: 30px;
    border-radius: 2px;
    transition: transform var(--dur-fast) var(--ease-move), opacity var(--dur-fast) var(--ease-move);
  }

  .portal-row.is-bazi .portal-bar {
    background: var(--accent);
  }

  .portal-row.is-shufang .portal-bar {
    background: var(--accent-study);
  }

  .portal-row.is-yiyang .portal-bar {
    background: var(--accent-sky);
  }

  .portal-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .portal-name {
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0.14em;
    line-height: 1.3;
  }

  .portal-note {
    font-size: 13px;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .portal-go {
    display: inline-flex;
    color: var(--ink-3);
    transition: transform var(--dur-fast) var(--ease-move), color var(--dur-fast) var(--ease-move);
  }

  @media (hover: hover) and (pointer: fine) {
    .portal-row:hover {
      background: var(--surface-2);
      padding-left: 8px;
    }
    .portal-row:hover .portal-bar {
      transform: scaleY(1.22);
    }
    .portal-row.is-bazi:hover .portal-go {
      color: var(--accent);
      transform: translateX(4px);
    }
    .portal-row.is-shufang:hover .portal-go {
      color: var(--accent-study);
      transform: translateX(4px);
    }
    .portal-row.is-yiyang:hover .portal-go {
      color: var(--accent-sky);
      transform: translateX(4px);
    }
  }

  @media (max-width: 960px) {
    .hero-inner {
      inset: 0;
      width: auto;
      padding: calc(var(--header-h) + 20px) 20px 0;
    }

    .hero-copy {
      gap: 16px;
    }

    .portal-list {
      position: absolute;
      top: calc(66% + 16px);
      left: 20px;
      right: 20px;
      max-width: none;
    }
  }

  @media (max-width: 767px) {
    .hero-copy {
      gap: 14px;
    }

    .hero-time {
      justify-content: center;
    }

    .status-slot {
      justify-content: center;
    }

    .date-line {
      font-size: 12px;
      justify-content: center;
    }

    .title-group {
      align-items: center;
      text-align: center;
      gap: 6px;
    }

    .hero-title {
      font-size: 36px;
      letter-spacing: 0.24em;
      margin-right: -0.24em;
    }

    .hero-coord {
      justify-content: center;
      font-size: 13.5px;
      gap: 6px;
    }

    .coord-term {
      font-size: 15.5px;
    }

    .hide-xs {
      display: none;
    }

    .portal-row {
      min-height: 54px;
      padding: 8px 4px 8px 0;
      gap: 12px;
    }

    .portal-bar {
      height: 24px;
    }

    .portal-name {
      font-size: 16.5px;
    }

    .portal-note {
      font-size: 12.5px;
    }
  }

  @media (max-width: 960px) and (max-height: 640px) {
    .portal-row {
      min-height: 48px;
      padding-block: 4px;
    }
  }
</style>
