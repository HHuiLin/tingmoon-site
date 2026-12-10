<script>
  import { HOU_LABELS } from "../lib/solar.js";
  import ScrollTabs from "../../shared/ui/ScrollTabs.svelte";
  import Button from "../../shared/ui/Button.svelte";
  import CopyButton from "../../shared/ui/CopyButton.svelte";
  import Icon from "../../shared/ui/Icon.svelte";

  let { solar } = $props();

  let selectedRi = $state(null);

  const activeValue = $derived(String(selectedRi ?? solar.termRiIndex));
  const currentMark = $derived(String(solar.termRiIndex));

  const tabItems = $derived(
    solar.seasonalTerms.map((item) => ({
      value: String(item.riIndex),
      label: item.name,
      sub: `${item.month}/${item.day}`,
    }))
  );

  const activeTerm = $derived(
    selectedRi != null
      ? solar.seasonalTerms.find((t) => t.riIndex === selectedRi) || solar.yearTerms[solar.termRiIndex]
      : solar.yearTerms[solar.termRiIndex]
  );

  const isViewingToday = $derived(selectedRi == null || selectedRi === solar.termRiIndex);
</script>

<section id="jieqi" class="act-section" aria-labelledby="jieqi-heading">
  <div class="act-inner">
    <div class="act-head">
      <p class="eyebrow">
        <Icon name="compass" size={16} />
        <span>节气与物候</span>
      </p>
      <div class="head-row">
        <h2 id="jieqi-heading" class="act-title serif">
          {solar.termName}
          <span class="title-lon num">黄经 {solar.longitude}°</span>
        </h2>
        <p class="next-meta num">
          距{solar.nextTermName}还有 {solar.daysUntilNext} 天（{solar.nextTermDate}）
        </p>
      </div>
    </div>

    <dl class="coord-grid" aria-label="今日节气坐标">
      <div class="coord-cell">
        <dt>本节气</dt>
        <dd class="serif num">第 {solar.dayInTerm} 天</dd>
      </div>
      <div class="coord-cell">
        <dt>今日干支</dt>
        <dd class="serif">{solar.ganzhiDay}日</dd>
      </div>
      <div class="coord-cell">
        <dt>当前物候</dt>
        <dd class="serif is-accent">{solar.pentadLabel} · {solar.currentPentad}</dd>
      </div>
      <div class="coord-cell">
        <dt>下一节气</dt>
        <dd class="serif num">{solar.nextTermName} · {solar.daysUntilNext} 天后</dd>
      </div>
    </dl>

    <div class="pentad-ribbon" aria-label="当前节气三候">
      {#each solar.pentads as name, idx}
        {@const active = idx === solar.pentadIndex}
        <div class="pentad-card" class:is-active={active}>
          <div class="pentad-top">
            <span class="pentad-step num">{HOU_LABELS[idx]} · 第 {idx * 5 + 1}–{idx === 2 ? solar.termLength : (idx + 1) * 5} 天</span>
            {#if active}
              <span class="pentad-now">当前候</span>
            {/if}
          </div>
          <p class="pentad-name serif">{name}</p>
        </div>
      {/each}
    </div>

    <div class="horizon-wrap">
      <div class="horizon-head">
        <span class="horizon-label">{solar.year} 年二十四节气</span>
        {#if !isViewingToday}
          <Button variant="ghost" size="sm" onclick={() => (selectedRi = null)}>
            <Icon name="compass" size={15} />
            <span>回到{solar.termName}</span>
          </Button>
        {/if}
      </div>

      <ScrollTabs
        items={tabItems}
        value={activeValue}
        {currentMark}
        label="二十四节气刻度"
        onchange={(val) => (selectedRi = Number(val))}
      />

      {#if !isViewingToday}
        <div class="inspect-bar" role="region" aria-live="polite">
          <strong class="serif">{activeTerm.name}</strong>
          <span class="num">{activeTerm.dateLabel} · 黄经 {activeTerm.lon}°</span>
          <span class="inspect-hou">{activeTerm.hou.join(" / ")}</span>
        </div>
      {/if}
    </div>

    <div class="calendar-bar">
      <div class="calendar-copy">
        <span class="calendar-title">
          <Icon name="calendar" size={17} />
          <span>节气日历</span>
        </span>
        <span class="calendar-note">每个节气当天早上 8 点提醒一次</span>
      </div>
      <div class="calendar-actions">
        <Button variant="sky" size="md" href="/jieqi.ics" download="jieqi.ics">
          <Icon name="download" size={15} />
          <span>下载日历文件</span>
        </Button>
        <CopyButton
          text="https://linyii.xin/jieqi.ics"
          label="复制订阅地址"
          copiedLabel="已复制地址"
          announcement="节气日历订阅地址已复制"
          variant="soft"
        />
      </div>
    </div>
  </div>
</section>

<style>
  .act-section {
    position: relative;
    z-index: 2;
    padding: 88px 0;
    border-top: 1px solid var(--line);
  }

  .act-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 28px;
    display: flex;
    flex-direction: column;
    gap: 32px;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    letter-spacing: 0.22em;
    color: var(--accent-sky);
    margin-bottom: 10px;
  }

  .head-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px 24px;
  }

  .act-title {
    font-size: clamp(28px, 3.6vw, 40px);
    font-weight: 500;
    letter-spacing: 0.14em;
    line-height: 1.2;
    display: inline-flex;
    align-items: baseline;
    gap: 16px;
  }

  .title-lon {
    font-family: var(--font-sans);
    font-size: 13.5px;
    font-weight: 400;
    letter-spacing: 0.1em;
    color: var(--ink-3);
  }

  .next-meta {
    font-size: 14.5px;
    color: var(--ink-2);
  }

  .coord-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }

  .coord-cell {
    padding: 20px 18px 20px 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .coord-cell + .coord-cell {
    padding-left: 20px;
    border-left: 1px solid var(--line);
  }

  .coord-cell dt {
    font-size: 12.5px;
    letter-spacing: 0.14em;
    color: var(--ink-3);
  }

  .coord-cell dd {
    font-size: 20px;
    letter-spacing: 0.08em;
    color: var(--ink);
  }

  .coord-cell dd.is-accent {
    color: var(--accent);
  }

  .pentad-ribbon {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .pentad-card {
    padding: 18px 20px;
    border-radius: var(--r-md);
    background: var(--surface);
    border: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .pentad-card.is-active {
    border-color: var(--accent-line);
    background: var(--accent-soft);
  }

  .pentad-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .pentad-step {
    font-size: 12.5px;
    color: var(--ink-3);
  }

  .pentad-now {
    font-size: 12px;
    padding: 2px 8px;
    border-radius: var(--r-full);
    background: var(--accent);
    color: #FFFFFF;
    letter-spacing: 0.08em;
  }

  .pentad-name {
    font-size: 20px;
    letter-spacing: 0.14em;
    color: var(--ink);
  }

  .pentad-card.is-active .pentad-name {
    color: var(--accent);
  }

  .horizon-wrap {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .horizon-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
  }

  .horizon-label {
    font-size: 13px;
    letter-spacing: 0.12em;
    color: var(--ink-3);
  }

  .inspect-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 18px;
    padding: 12px 16px;
    border-radius: var(--r-sm);
    background: var(--surface);
    border: 1px solid var(--line);
    font-size: 14px;
    color: var(--ink-2);
    animation: inspect-in 200ms var(--ease-enter);
  }

  @keyframes inspect-in {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .inspect-bar strong {
    font-size: 17px;
    font-weight: 500;
    color: var(--ink);
    letter-spacing: 0.12em;
  }

  .inspect-hou {
    color: var(--ink-3);
  }

  .calendar-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px 24px;
    padding: 20px 22px;
    border-radius: var(--r-md);
    background: var(--surface);
    border: 1px solid var(--line);
  }

  .calendar-copy {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .calendar-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 15.5px;
    font-weight: 500;
    color: var(--ink);
  }

  .calendar-note {
    font-size: 13.5px;
    color: var(--ink-3);
  }

  .calendar-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  @media (max-width: 900px) {
    .coord-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .coord-cell:nth-child(3) {
      padding-left: 0;
      border-left: 0;
    }

    .coord-cell:nth-child(3),
    .coord-cell:nth-child(4) {
      border-top: 1px solid var(--line);
    }

    .pentad-ribbon {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 767px) {
    .act-section {
      padding: 60px 0;
    }

    .act-inner {
      padding: 0 18px;
      gap: 24px;
    }

    .coord-cell dd {
      font-size: 17px;
    }

    .calendar-bar {
      padding: 16px;
    }

    .calendar-actions {
      width: 100%;
    }
  }
</style>
