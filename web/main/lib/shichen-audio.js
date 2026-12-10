const CHIME_FREQS = [352, 374, 396, 440, 495, 528, 594, 528, 495, 440, 396, 374];

function createOrganicNoiseBuffer(ctx, seconds) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let brown = 0;

  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    brown = (brown + 0.02 * w) / 1.02;
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.95 * b2 + w * 0.048;
    const pink = (b0 + b1 + b2 + w * 0.02) * 0.55;
    data[i] = brown * 1.8 + pink * 0.45;
  }

  const fade = Math.min(2048, Math.floor(length * 0.05));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    const tailIdx = length - fade + i;
    data[i] = data[i] * t + data[tailIdx] * (1 - t);
  }
  return buffer;
}

export function createShichenAudio(ctx, { minute = 720, daylight = 0.5 } = {}) {
  let destroyed = false;
  let hiddenPaused = false;
  let lastChimeAt = 0;
  let lastTickAt = 0;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.connect(ctx.destination);

  const noiseBuf = createOrganicNoiseBuffer(ctx, 4);

  const deepSrc = ctx.createBufferSource();
  deepSrc.buffer = noiseBuf;
  deepSrc.loop = true;

  const deepFilter = ctx.createBiquadFilter();
  deepFilter.type = "lowpass";
  deepFilter.Q.value = 0.7;

  const deepGain = ctx.createGain();
  deepSrc.connect(deepFilter).connect(deepGain).connect(master);

  const airSrc = ctx.createBufferSource();
  airSrc.buffer = noiseBuf;
  airSrc.loop = true;
  airSrc.playbackRate.value = 1.18;

  const airFilter = ctx.createBiquadFilter();
  airFilter.type = "bandpass";
  airFilter.Q.value = 1.05;

  const airGain = ctx.createGain();
  airSrc.connect(airFilter).connect(airGain).connect(master);

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.075;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 55;
  lfo.connect(lfoDepth).connect(airFilter.frequency);

  const chimeBus = ctx.createGain();
  chimeBus.gain.value = 0.85;
  chimeBus.connect(master);

  const applyClock = (nextMinute, nextDaylight, immediate = false) => {
    if (destroyed) return;
    const t = ctx.currentTime;
    const d = Math.max(0, Math.min(1, nextDaylight));
    const phase = ((nextMinute % 1440) + 1440) % 1440;
    const duskWarmth = Math.exp(-Math.pow((phase - 1080) / 180, 2));
    const dawnClarity = Math.exp(-Math.pow((phase - 360) / 160, 2));

    const deepHz = 145 + d * 145 + duskWarmth * 35;
    const airHz = 290 + d * 420 + dawnClarity * 110;
    const deepVol = 0.44 - d * 0.12 + duskWarmth * 0.06;
    const airVol = 0.13 + d * 0.2 + dawnClarity * 0.06;

    if (immediate) {
      deepFilter.frequency.setValueAtTime(deepHz, t);
      airFilter.frequency.setValueAtTime(airHz, t);
      deepGain.gain.setValueAtTime(deepVol, t);
      airGain.gain.setValueAtTime(airVol, t);
    } else {
      deepFilter.frequency.setTargetAtTime(deepHz, t, 0.22);
      airFilter.frequency.setTargetAtTime(airHz, t, 0.22);
      deepGain.gain.setTargetAtTime(deepVol, t, 0.25);
      airGain.gain.setTargetAtTime(airVol, t, 0.25);
    }
  };

  applyClock(minute, daylight, true);

  deepSrc.start();
  airSrc.start();
  lfo.start();
  master.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 1.1);

  const onVisibility = () => {
    if (destroyed) return;
    if (document.hidden) {
      hiddenPaused = true;
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(0.0001, t, 0.08);
      window.setTimeout(() => {
        if (!destroyed && hiddenPaused && ctx.state === "running") {
          ctx.suspend().catch(() => {});
        }
      }, 220);
    } else if (hiddenPaused) {
      hiddenPaused = false;
      ctx
        .resume()
        .then(() => {
          if (destroyed) return;
          const t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(0.18, t, 0.35);
        })
        .catch(() => {});
    }
  };

  const onPageHide = () => {
    if (!destroyed && ctx.state === "running") {
      ctx.suspend().catch(() => {});
    }
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onPageHide);

  const strikeChime = (shichenIndex, speed = 0) => {
    if (destroyed || hiddenPaused || ctx.state !== "running") return;
    const nowMs = performance.now();
    if (nowMs - lastChimeAt < 75) return;
    lastChimeAt = nowMs;

    const baseFreq = CHIME_FREQS[((shichenIndex % 12) + 12) % 12];
    const energy = Math.max(0, Math.min(1, speed / 900));
    const amp = 0.065 + energy * 0.045;
    const t = ctx.currentTime;
    const partials = [
      [1, amp, 0.72],
      [1.5, amp * 0.42, 0.48],
      [2.5, amp * 0.16, 0.32],
    ];

    for (const [ratio, vol, decay] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * ratio, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(gain).connect(chimeBus);
      osc.start(t);
      osc.stop(t + decay + 0.04);
    }
  };

  const tickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
  const tickData = tickBuf.getChannelData(0);
  for (let i = 0; i < tickData.length; i++) {
    tickData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.004));
  }

  const tickKe = (speed = 0) => {
    if (destroyed || hiddenPaused || ctx.state !== "running") return;
    const nowMs = performance.now();
    if (nowMs - lastTickAt < 40) return;
    lastTickAt = nowMs;

    const energy = Math.max(0, Math.min(1, speed / 900));
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = tickBuf;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2600 + energy * 700;
    band.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.32 + energy * 0.14, t + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
    src.connect(band).connect(gain).connect(chimeBus);
    src.start(t);
    src.stop(t + 0.032);
    src.onended = () => {
      src.disconnect();
      band.disconnect();
      gain.disconnect();
    };
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onPageHide);
    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
      master.gain.linearRampToValueAtTime(0.0001, t + 0.42);
    } catch {}
    window.setTimeout(() => {
      try {
        deepSrc.stop();
        airSrc.stop();
        lfo.stop();
      } catch {}
      ctx.close().catch(() => {});
    }, 480);
  };

  return {
    setClock({ minute: nextMinute, daylight: nextDaylight }) {
      applyClock(nextMinute, nextDaylight, false);
    },
    strikeChime,
    tickKe,
    destroy,
  };
}
