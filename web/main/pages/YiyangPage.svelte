<script>
  import { onMount, tick } from "svelte";
  import PageShell from "../components/PageShell.svelte";
  import Icon from "../../shared/ui/Icon.svelte";
  import Button from "../../shared/ui/Button.svelte";
  import { formatYmd, getSolarSnapshot, HOU_LABELS, TERMS_RI_ORDER } from "../lib/solar.js";

  let { data, buildYmd } = $props();

  const NOTICE = "这里讲的都是古人的看法，不讲治病，也不开方。身体不舒服，先去看医生。";
  const SEASONS = [
    { name: "春", from: 0 },
    { name: "夏", from: 6 },
    { name: "秋", from: 12 },
    { name: "冬", from: 18 },
  ];
  const LAYERS = [
    { ceng: "天", lei: ["顺时"], ju: "春夏养阳，秋冬养阴，以从其根", chu: "《素问》", book: "《黄帝内经》", note: "顺时，有常有节。天，也给心和身打底。" },
    { ceng: "心", lei: ["调神"], ju: "修性以保神，安心以全身", chu: "嵇康", book: "嵇康《养生论》", note: "养神为先，少私寡欲。" },
    { ceng: "身", lei: ["起居", "饮食", "动形"], ju: "食饮有节，起居有常", chu: "《素问》", book: "曹庭栋《老老恒言》", note: "睡、坐、走、吃这些小事。" },
  ];

  const terms = data.jq.map(([term, lei, ju, chu, title]) => ({
    term,
    lei,
    ceng: data.ceng[lei] || "身",
    ju,
    chu,
    title,
    wen: data.wen[term] || null,
    hou: TERMS_RI_ORDER.find((t) => t.name === term)?.hou || [],
  }));
  const layerCount = (lei) => terms.filter((t) => lei.includes(t.lei)).length;

  let today = $state(buildYmd);
  let selected = $state(null);
  let picked = $state(false);
  let articleEl = $state(null);

  const solar = $derived(getSolarSnapshot(today, data.jieqi));
  const currentTerm = $derived(solar.termName);
  const shown = $derived(terms.find((t) => t.term === (selected || currentTerm)) || terms[0]);
  const isCurrent = $derived(shown.term === currentTerm);

  async function pick(term) {
    selected = term === currentTerm ? null : term;
    picked = true;
    await tick();
    articleEl?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  onMount(() => {
    today = formatYmd(new Date());
  });
</script>

<PageShell current="yiyang" channel={data.channel}>
  <div class="yiyang">
    <div class="page-wrap">
      <header class="page-head">
        <h1 class="page-title">颐养</h1>
      </header>

      <section class="axis yi-hero" aria-label="颐的来历">
        <div class="axis-rail gua" aria-hidden="true">
          {#each [1, 0, 0, 0, 0, 1] as yang, i}
            <span class="yao" class:yang style={`--i: ${5 - i}`}><span></span><span></span></span>
          {/each}
        </div>
        <div class="axis-main yi-copy">
          <figure class="xiang">
            <blockquote class="serif">
              <p>山下有雷，颐</p>
              <p>君子以慎言语，节饮食</p>
            </blockquote>
            <figcaption>《周易·颐·象传》</figcaption>
          </figure>
          <div class="yi-plain">
            <p>颐，是腮颊。山在上不动，雷在下动，像一张说话、吃饭的嘴。</p>
            <p>古人看着它，想到养生：话，出口慢一点；饭，入口少一点。</p>
          </div>
        </div>
      </section>
    </div>

    <section id="dangling-qu" class="essay-act" bind:this={articleEl} aria-labelledby={`essay-${shown.term}`}>
      <div class="page-wrap axis">
        <aside class="axis-rail essay-side">
          <p class="side-term serif">{shown.term}</p>
          <p class="side-state num">
            {#if isCurrent}<span class="dot" aria-hidden="true"></span>当令 · 第 {solar.dayInTerm} 天 · {/if}{shown.ceng} · {shown.lei}
          </p>
          <ol class="hou">
            {#each shown.hou as h, i}
              <li class:is-now={isCurrent && solar.pentadIndex === i}>
                <span class="hou-label">{HOU_LABELS[i]}</span>
                <span class="hou-name serif">{h}</span>
              </li>
            {/each}
          </ol>
          <div class="back-slot" class:is-idle={isCurrent} inert={isCurrent}>
            <Button variant="outline" size="sm" onclick={() => pick(currentTerm)}>
              <span>回到{currentTerm}</span>
            </Button>
          </div>
        </aside>

        <div class="axis-main essay-stack" class:has-picked={picked}>
          {#each terms as t (t.term)}
            {@const on = t.term === shown.term}
            <article class="essay" class:is-shown={on} aria-hidden={!on} inert={!on}>
              <h2 id={`essay-${t.term}`} class="essay-title serif">{t.title}</h2>

              <figure class="essay-quote">
                <blockquote class="serif">{t.wen?.ju || t.ju}</blockquote>
                <figcaption>{t.wen?.chu || t.chu}</figcaption>
              </figure>

              {#if t.wen}
                <p class="essay-lead">{t.wen.baihua}</p>
                <div class="essay-body">
                  {#each t.wen.daoli as para}
                    <p>{para}</p>
                  {/each}
                </div>
                <div class="small-thing">
                  <span class="st-icon" aria-hidden="true"><Icon name="leaf-season" size={18} /></span>
                  <p>{t.wen.xiaoshi}</p>
                </div>
              {:else}
                <p class="essay-lead">这一篇还在写。</p>
              {/if}

              <p class="notice">{NOTICE}</p>
            </article>
          {/each}
        </div>
      </div>
    </section>

    <section class="year-act page-wrap axis axis-wide" aria-labelledby="year-title">
      <div class="axis-rail rail-stack">
        <h2 id="year-title" class="rail-title">一年 24 篇</h2>
        <Button variant="sky" size="sm" href="/jieqi.ics" download="jieqi.ics">
          <Icon name="calendar" size={15} />
          <span>加进日历</span>
        </Button>
      </div>
      <div class="axis-main year">
        {#each SEASONS as season}
          <div class="season">
            <h3 class="season-name serif">{season.name}</h3>
            <ul class="season-terms">
              {#each terms.slice(season.from, season.from + 6) as t}
                <li>
                  <button
                    type="button"
                    class="term pressable"
                    class:is-current={t.term === currentTerm}
                    aria-current={t.term === shown.term ? "true" : undefined}
                    onclick={() => pick(t.term)}
                  >
                    <span class="term-name serif">{t.term}</span>
                    <span class="term-title">{t.title}</span>
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/each}
      </div>
    </section>

    <section class="layers-act page-wrap axis axis-wide" aria-labelledby="layers-title">
      <h2 id="layers-title" class="axis-rail rail-title">天 · 心 · 身</h2>
      <div class="axis-main">
        <div class="layers">
          {#each LAYERS as layer}
            <article class="layer" aria-label={layer.ceng}>
              <p class="layer-char serif" aria-hidden="true">{layer.ceng}</p>
              <h3 class="layer-lei">{layer.lei.join(" · ")}</h3>
              <figure class="layer-quote">
                <blockquote class="serif">{layer.ju}</blockquote>
                <figcaption>{layer.chu}</figcaption>
              </figure>
              <p class="layer-book"><span class="serif">{layer.book}</span><span class="num"> · {layerCount(layer.lei)} 篇</span></p>
              <p class="layer-note">{layer.note}</p>
            </article>
          {/each}
        </div>
        <dl class="side-notes">
          <div>
            <dt>旁证</dt>
            <dd>《吕氏春秋》“流水不腐”、华佗“人体欲得劳动”</dd>
          </div>
          <div>
            <dt>取舍</dt>
            <dd>嵇康同一篇也讲服食（吃丹药一类），这里不取。</dd>
          </div>
        </dl>
      </div>
    </section>
  </div>
</PageShell>

<style>
  .yiyang {
    --sky: var(--accent-sky);
  }

  .yi-hero {
    align-items: center;
    padding: 64px 0 88px;
  }

  .gua {
    width: min(200px, 100%);
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .yao {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 22%;
    height: 14px;
  }

  .yao span {
    border-radius: 2px;
    background: var(--ink);
    opacity: 0.82;
    transform-origin: center;
    animation: yao-in var(--dur-slow) var(--ease-enter) both;
    animation-delay: calc(var(--i) * 90ms + 120ms);
  }

  .yao.yang span:first-child {
    grid-column: 1 / -1;
    background: var(--sky);
    opacity: 1;
  }

  .yao.yang span:last-child {
    display: none;
  }

  @keyframes yao-in {
    from {
      transform: scaleX(0.2);
      opacity: 0;
    }
  }

  .yi-copy {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .xiang blockquote {
    margin: 0;
    font-size: clamp(22px, 2.6vw, 30px);
    line-height: 1.6;
    letter-spacing: 0.12em;
  }

  .xiang figcaption,
  .essay-quote figcaption,
  .layer-quote figcaption {
    margin-top: 10px;
    font-size: 13px;
    color: var(--ink-3);
  }

  .xiang figcaption,
  .layer-quote figcaption {
    margin-left: -0.5em;
  }

  .yi-plain {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    font-size: 15px;
    line-height: 1.85;
    color: var(--ink-2);
  }

  .essay-act {
    padding: 88px 0 104px;
    background: var(--surface);
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    scroll-margin-top: var(--header-h);
  }

  .essay-side {
    position: sticky;
    top: calc(var(--header-h) + 32px);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }

  .side-term {
    font-size: 56px;
    font-weight: 500;
    letter-spacing: 0.16em;
    line-height: 1.05;
    color: var(--sky);
  }

  .side-state {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 13px;
    letter-spacing: 0.08em;
    color: var(--ink-2);
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--sky);
  }

  .hou {
    width: 100%;
    margin: 12px 0 8px;
    border-top: 1px solid var(--line);
  }

  .hou li {
    display: flex;
    align-items: baseline;
    gap: 14px;
    padding: 12px 0;
    border-bottom: 1px solid var(--line-subtle);
    color: var(--ink-3);
  }

  .hou-label {
    font-size: 12px;
    letter-spacing: 0.12em;
  }

  .hou-name {
    white-space: nowrap;
    font-size: 16px;
    letter-spacing: 0.1em;
    color: var(--ink-2);
  }

  .hou li.is-now .hou-name {
    color: var(--ink);
  }

  .hou li.is-now .hou-label {
    color: var(--sky);
  }

  .essay-stack {
    display: grid;
  }

  .essay {
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    gap: 28px;
    visibility: hidden;
  }

  .essay.is-shown {
    visibility: visible;
  }

  .has-picked .essay.is-shown {
    animation: essay-in var(--dur-slow) var(--ease-enter) both;
  }

  .back-slot.is-idle {
    visibility: hidden;
  }

  @keyframes essay-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }

  .essay-title {
    font-size: clamp(28px, 3.4vw, 40px);
    font-weight: 500;
    letter-spacing: 0.08em;
    line-height: 1.35;
  }

  .essay-quote {
    padding: 8px 0 8px 24px;
    border-left: 2px solid var(--sky);
  }

  .essay-quote blockquote {
    margin: 0;
    font-size: clamp(20px, 2.2vw, 25px);
    line-height: 1.7;
    letter-spacing: 0.1em;
  }

  .essay-lead {
    font-size: 18px;
    line-height: 1.85;
  }

  .essay-body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    font-size: 16px;
    line-height: 1.95;
    color: var(--ink-2);
  }

  .small-thing {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 14px;
    padding: 20px 22px;
    border-radius: var(--r-xs);
    background: var(--accent-sky-soft);
    font-size: 16px;
    line-height: 1.85;
  }

  .st-icon {
    color: var(--sky);
    padding-top: 4px;
  }

  .notice {
    margin-top: auto;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    font-size: 13px;
    color: var(--ink-3);
  }

  .year-act,
  .layers-act {
    padding-top: 88px;
    padding-bottom: 88px;
  }

  .rail-stack {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
  }

  .year {
    border-top: 1px solid var(--line);
  }

  .season {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    align-items: center;
    border-bottom: 1px solid var(--line);
  }

  .season-name {
    font-size: 20px;
    font-weight: 500;
    color: var(--ink-3);
  }

  .season-terms {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .term {
    position: relative;
    width: 100%;
    min-height: 84px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 14px 10px 14px 14px;
    border-left: 1px solid var(--line-subtle);
    text-align: left;
  }

  .term::before {
    content: "";
    position: absolute;
    left: -1px;
    top: 18px;
    bottom: 18px;
    width: 2px;
    background: var(--sky);
    transform: scaleY(0);
    transition: transform var(--dur-move) var(--ease-move);
  }

  .term[aria-current="true"] {
    background: var(--surface);
  }

  .term[aria-current="true"]::before {
    transform: scaleY(1);
  }

  .term-name {
    font-size: 17px;
    letter-spacing: 0.12em;
  }

  .term.is-current .term-name {
    color: var(--sky);
  }

  .term.is-current .term-name::after {
    content: "";
    display: inline-block;
    width: 5px;
    height: 5px;
    margin-left: 6px;
    border-radius: 50%;
    background: var(--sky);
    vertical-align: middle;
  }

  .term-title {
    font-size: 12.5px;
    color: var(--ink-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .layers-act {
    border-top: 1px solid var(--line);
  }

  .layers {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-top: 1px solid var(--line);
  }

  .layer {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 28px 28px 32px 0;
  }

  .layer + .layer {
    padding-left: 28px;
    border-left: 1px solid var(--line);
  }

  .layer-char {
    font-size: 60px;
    line-height: 1;
    color: transparent;
    -webkit-text-stroke: 1px var(--sky);
  }

  .layer-lei {
    font-size: 13px;
    font-weight: 400;
    letter-spacing: 0.16em;
    color: var(--sky);
  }

  .layer-quote blockquote {
    margin: 0;
    font-size: 19px;
    line-height: 1.7;
    letter-spacing: 0.08em;
  }

  .layer-book {
    margin-top: auto;
    padding-top: 14px;
    border-top: 1px solid var(--line-subtle);
    font-size: 14px;
  }

  .layer-book .num {
    color: var(--ink-3);
  }

  .layer-note {
    font-size: 13.5px;
    color: var(--ink-2);
  }

  .side-notes {
    margin: 28px 0 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: 13.5px;
    color: var(--ink-2);
  }

  .side-notes div {
    display: flex;
    gap: 16px;
  }

  .side-notes dt {
    flex: none;
    color: var(--ink-3);
    letter-spacing: 0.12em;
  }

  @media (hover: hover) and (pointer: fine) {
    .term:hover {
      background: var(--surface-2);
    }
  }

  @media (max-width: 1100px) {
    .season-terms {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 960px) {
    .essay-side {
      position: static;
    }
    .rail-stack {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      width: 100%;
    }
  }

  @media (max-width: 767px) {
    .yi-hero {
      padding: 32px 0 56px;
    }
    .gua {
      width: 140px;
      gap: 10px;
    }
    .yao {
      height: 9px;
    }
    .essay-act,
    .year-act,
    .layers-act {
      padding-top: 56px;
      padding-bottom: 64px;
    }
    .side-term {
      font-size: 44px;
    }
    .season {
      grid-template-columns: minmax(0, 1fr);
      padding-top: 16px;
    }
    .season-name {
      font-size: 18px;
    }
    .season-terms {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .term {
      min-height: 72px;
      border-left: 0;
      border-top: 1px solid var(--line-subtle);
      padding-left: 12px;
    }
    .layers {
      grid-template-columns: minmax(0, 1fr);
    }
    .layer,
    .layer + .layer {
      padding: 28px 0;
      border-left: 0;
    }
    .layer + .layer {
      border-top: 1px solid var(--line);
    }
  }
</style>
