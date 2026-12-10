<script>
  import { onMount } from "svelte";
  import { BAZI_HREF } from "../../shared/lib/env.js";
  import { markAfterMovingOldData, readSizhuMark } from "../lib/sizhu-bridge.js";
  import { STEM_ELEMENT, BRANCH_ELEMENT } from "../lib/solar.js";
  import Button from "../../shared/ui/Button.svelte";
  import Icon from "../../shared/ui/Icon.svelte";

  const baziUrl = BAZI_HREF;
  let mark = $state(null);
  let revealed = $state(false);

  const PLACEHOLDER_COLS = [
    { l: "年", g: null, z: null, gs: "", zs: "" },
    { l: "月", g: null, z: null, gs: "", zs: "" },
    { l: "日", g: null, z: null, gs: "", zs: "" },
    { l: "时", g: null, z: null, gs: "", zs: "" },
  ];

  const cols = $derived(mark ? mark.cols : PLACEHOLDER_COLS);

  function showMark(incoming) {
    mark = incoming;
    requestAnimationFrame(() => {
      revealed = true;
    });
  }

  onMount(() => {
    const saved = readSizhuMark();
    if (saved) showMark(saved);
    return markAfterMovingOldData((moved) => {
      if (!saved) showMark(moved);
    });
  });

  function stemInfo(g) {
    return g ? STEM_ELEMENT[g] || { el: "", cls: "" } : null;
  }

  function branchInfo(z) {
    return z ? BRANCH_ELEMENT[z] || { el: "", cls: "" } : null;
  }
</script>

<section id="bazi" class="bazi-act" aria-labelledby="bazi-heading">
  <div class="bazi-inner">
    <div class="bazi-intro">
      <p class="eyebrow">
        <Icon name="pillars-grid" size={16} />
        <span>白话命书</span>
      </p>
      <h2 id="bazi-heading" class="act-title serif">
        {mark ? "你的四柱命盘" : "按真太阳时排一张命盘"}
      </h2>
      <p class="act-desc">
        年柱、月柱按节气交界换，日柱、时柱按当地真太阳时算。排盘只在你的浏览器里完成，出生信息不上传。
      </p>
      <div class="bazi-actions">
        <Button variant="accent" size="lg" href={baziUrl} navLabel="白话命书">
          <span>{mark ? "打开我的命盘" : "进入白话命书"}</span>
          <Icon name="arrow-right" size={16} />
        </Button>
      </div>
    </div>

    <a
      class="pillars-frame pressable"
      class:has-mark={Boolean(mark)}
      class:is-revealed={revealed}
      href={baziUrl}
      data-nav-label="白话命书"
      aria-label={mark ? `打开我的命盘，日主${mark.day}，${mark.start}岁起运` : "进入白话命书排盘"}
    >
      <div class="pillars-grid">
        {#each cols as col, idx}
          {@const isDay = col.l === "日"}
          {@const sInfo = stemInfo(col.g)}
          {@const bInfo = branchInfo(col.z)}
          <div
            class="pillar-col"
            class:is-day={Boolean(mark) && isDay}
            style={`--stagger: ${idx * 45}ms`}
          >
            <div class="col-head">
              <span class="col-label">{col.l}柱</span>
              <span class="col-god" class:is-daymaster={Boolean(mark) && isDay}>
                {mark ? (col.g ? col.gs : "未填") : "·"}
              </span>
            </div>

            <div class="col-body">
              {#if mark}
                {#if col.g}
                  <div class="gz-row">
                    <span class={`gz-char serif ${sInfo?.cls || ""}`}>{col.g}</span>
                    <span class="gz-el">{sInfo?.el || ""}</span>
                  </div>
                  <div class="gz-row">
                    <span class={`gz-char serif ${bInfo?.cls || ""}`}>{col.z}</span>
                    <span class="gz-el">{bInfo?.el || ""}</span>
                  </div>
                {:else}
                  <div class="gz-unknown">时辰未填</div>
                {/if}
              {:else}
                <span class="gz-empty serif" aria-hidden="true">—</span>
                <span class="gz-empty serif" aria-hidden="true">—</span>
              {/if}
            </div>

            <div class="col-foot">
              <span class="col-zgod">{mark ? (col.g ? col.zs : "") : ""}</span>
            </div>
          </div>
        {/each}
      </div>

      <div class="frame-foot">
        {#if mark}
          <span class="frame-summary num">
            日主 <strong class="serif">{mark.day}</strong> · {mark.start} 岁起运
          </span>
          <span class="frame-go">
            <span>查看完整命盘</span>
            <Icon name="arrow-right" size={15} />
          </span>
        {:else}
          <span class="frame-summary">在白话命书排过盘后，这里会直接显示你的四柱与起运岁数</span>
          <span class="frame-go">
            <span>去排盘</span>
            <Icon name="arrow-right" size={15} />
          </span>
        {/if}
      </div>
    </a>
  </div>
</section>

<style>
  .bazi-act {
    position: relative;
    z-index: 2;
    padding: 96px 0;
    border-top: 1px solid var(--line);
  }

  .bazi-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 28px;
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    gap: 48px;
    align-items: center;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    letter-spacing: 0.22em;
    color: var(--accent);
    margin-bottom: 12px;
  }

  .act-title {
    font-size: clamp(26px, 3.2vw, 36px);
    font-weight: 500;
    letter-spacing: 0.1em;
    line-height: 1.3;
    margin-bottom: 16px;
  }

  .act-desc {
    font-size: 15.5px;
    line-height: 1.85;
    color: var(--ink-2);
    max-width: 34rem;
    margin-bottom: 28px;
  }

  .pillars-frame {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    height: 300px;
    border-radius: var(--r-lg);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    overflow: hidden;
    box-shadow: var(--shadow-sm);
  }

  @media (hover: hover) and (pointer: fine) {
    .pillars-frame:hover {
      border-color: var(--accent-line);
      box-shadow: var(--shadow-md);
    }
  }

  .pillars-grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .pillar-col {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    padding: 20px 10px 16px;
    position: relative;
  }

  .pillar-col + .pillar-col {
    border-left: 1px solid var(--line);
  }

  .pillar-col.is-day {
    background: var(--accent-soft);
  }

  .pillar-col.is-day::before {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: var(--accent);
  }

  .has-mark .col-body,
  .has-mark .col-god,
  .has-mark .col-zgod {
    opacity: 0;
    transform: translateY(6px);
    transition: opacity var(--dur-enter) var(--ease-enter) var(--stagger), transform var(--dur-enter) var(--ease-enter) var(--stagger);
  }

  .has-mark.is-revealed .col-body,
  .has-mark.is-revealed .col-god,
  .has-mark.is-revealed .col-zgod {
    opacity: 1;
    transform: translateY(0);
  }

  .col-head {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-height: 40px;
  }

  .col-label {
    font-size: 12px;
    letter-spacing: 0.14em;
    color: var(--ink-3);
  }

  .col-god {
    font-size: 12.5px;
    color: var(--ink-2);
    letter-spacing: 0.06em;
  }

  .col-god.is-daymaster {
    color: var(--accent);
    font-weight: 500;
  }

  .col-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 112px;
  }

  .gz-row {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
  }

  .gz-char {
    font-size: 34px;
    line-height: 1.1;
    color: var(--ink);
  }

  .gz-char.wx-mu { color: var(--wx-mu); }
  .gz-char.wx-huo { color: var(--wx-huo); }
  .gz-char.wx-tu { color: var(--wx-tu); }
  .gz-char.wx-jin { color: var(--wx-jin); }
  .gz-char.wx-shui { color: var(--wx-shui); }

  .gz-el {
    font-size: 11.5px;
    color: var(--ink-3);
  }

  .gz-empty {
    font-size: 28px;
    color: var(--ink-3);
    opacity: 0.32;
    line-height: 1.25;
  }

  .gz-unknown {
    font-size: 13px;
    color: var(--ink-3);
    letter-spacing: 0.08em;
  }

  .col-foot {
    min-height: 20px;
    display: flex;
    align-items: center;
  }

  .col-zgod {
    font-size: 12px;
    color: var(--ink-3);
  }

  .frame-foot {
    height: 48px;
    padding: 0 20px;
    border-top: 1px solid var(--line);
    background: var(--surface-2);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
  }

  .frame-summary {
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .frame-summary strong {
    font-weight: 500;
    color: var(--accent);
  }

  .frame-go {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--accent);
    white-space: nowrap;
    flex: none;
  }

  @media (max-width: 960px) {
    .bazi-inner {
      grid-template-columns: 1fr;
      gap: 32px;
    }
  }

  @media (max-width: 767px) {
    .bazi-act {
      padding: 64px 0;
    }

    .bazi-inner {
      padding: 0 18px;
      gap: 24px;
    }

    .pillars-frame {
      height: 276px;
    }

    .pillar-col {
      padding: 16px 6px 12px;
    }

    .gz-char {
      font-size: 28px;
    }

    .frame-foot {
      padding: 0 14px;
      font-size: 12.5px;
    }
  }
</style>
