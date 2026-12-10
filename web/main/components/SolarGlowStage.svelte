<script>
  import Icon from "../../shared/ui/Icon.svelte";

  let {
    lightRgb,
    light = [0, 1],
    lightI = 1,
    scrollProgress = 0,
    soundOn = false,
    onToggleSound = null,
  } = $props();

  const hideToggleAtFooter = $derived(scrollProgress > 0.72);

  function quiet(rgb, alpha, white = 0) {
    const gray = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
    const mix = (c) => Math.round((white + (1 - white) * (c + (gray - c) * 0.42)) * 255);
    return `rgba(${mix(rgb[0])}, ${mix(rgb[1])}, ${mix(rgb[2])}, ${alpha})`;
  }

  const beamStyle = $derived.by(() => {
    const rgb = lightRgb.map((v) => v / 255);
    const a = (k) => (k * lightI).toFixed(2);
    return [
      `--beam-light: ${quiet(rgb, a(0.8), 0.8)}`,
      `--beam-light-wide: ${quiet(rgb, a(0.5), 0.82)}`,
      `--beam-dark: ${quiet(rgb, a(0.34))}`,
      `--beam-dark-wide: ${quiet(rgb, a(0.18))}`,
      `--beam-dx: ${(light[0] * 9).toFixed(2)}vw`,
      `--beam-dy: ${(light[1] * 9).toFixed(2)}vh`,
    ].join("; ");
  });
</script>

<div class="glow-stage" style={beamStyle} aria-hidden="true">
  <div class="glow-beam"></div>
</div>

{#if onToggleSound}
  <div class="ambient-dock" class:is-tucked={hideToggleAtFooter}>
    <button
      type="button"
      class="dock-btn pressable"
      class:is-on={soundOn}
      aria-pressed={soundOn}
      aria-label={soundOn ? "关闭时辰声景" : "开启时辰声景"}
      tabindex={hideToggleAtFooter ? -1 : 0}
      onclick={onToggleSound}
    >
      <span class="dock-ico" class:is-active={soundOn} aria-hidden="true">
        <Icon name={soundOn ? "sound-on" : "sound-off"} size={16} />
      </span>
      <span>{soundOn ? "关声景" : "开声景"}</span>
    </button>
  </div>
{/if}

<style>
  @property --beam-light {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  @property --beam-dark {
    syntax: "<color>";
    inherits: true;
    initial-value: transparent;
  }

  .glow-stage {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
    transition: --beam-light var(--dur-slow) var(--ease-move), --beam-dark var(--dur-slow) var(--ease-move);
  }

  .glow-beam {
    position: absolute;
    left: 42%;
    top: -12%;
    width: 64%;
    height: 112%;
    background:
      radial-gradient(46% 42% at 50% 50%, var(--beam-light), transparent 74%),
      radial-gradient(70% 66% at 50% 50%, var(--beam-light-wide), transparent 80%);
    transform: translate3d(var(--beam-dx, 0), var(--beam-dy, 0), 0);
    transition: transform var(--dur-slow) var(--ease-move);
  }

  :global(:root[data-theme="dark"]) .glow-beam {
    background:
      radial-gradient(46% 42% at 50% 50%, var(--beam-dark), transparent 74%),
      radial-gradient(70% 66% at 50% 50%, var(--beam-dark-wide), transparent 80%);
  }

  .ambient-dock {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 300;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    transition: opacity var(--dur-move) var(--ease-move), transform var(--dur-move) var(--ease-move);
  }

  .ambient-dock.is-tucked {
    opacity: 0;
    transform: translateY(10px);
    pointer-events: none;
  }

  .dock-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 44px;
    padding: 0 14px;
    border-radius: var(--r-full);
    background: var(--surface-overlay);
    border: 1px solid var(--line);
    color: var(--ink-3);
    font-size: 12.5px;
    letter-spacing: 0.08em;
    transition: color var(--dur-fast) var(--ease-move), border-color var(--dur-fast) var(--ease-move);
  }

  .dock-btn.is-on {
    color: var(--ink);
    border-color: var(--accent-line);
  }

  @media (hover: hover) and (pointer: fine) {
    .dock-btn:hover {
      color: var(--ink);
      border-color: var(--line-strong);
    }
  }

  .dock-ico {
    display: inline-flex;
    color: var(--ink-3);
  }

  .dock-ico.is-active {
    color: var(--accent);
  }

  @media (max-width: 960px) {
    .glow-beam {
      left: 0;
      top: -18%;
      width: 100%;
      height: 70%;
    }
  }

  @media (max-width: 767px) {
    .ambient-dock {
      right: 12px;
      bottom: 12px;
    }

    .dock-btn {
      padding: 0 12px;
      font-size: 12px;
    }
  }
</style>
