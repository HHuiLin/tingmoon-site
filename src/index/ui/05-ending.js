  const menJ = document.querySelector(".gate");
  const STILL_ON_GATE_MS = 20000;
  let dengDai;
  const restartStillnessTimer = () => {
    clearTimeout(dengDai);
    if (menJ.classList.contains("jing")) return;
    dengDai = setTimeout(() => {
      if (scrollY < menJ.offsetHeight * 0.4 && document.visibilityState === "visible") {
        menJ.classList.add("jing");
        if (window.shuiBo) window.shuiBo();
        ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => removeEventListener(t, restartStillnessTimer));
      } else restartStillnessTimer();
    }, STILL_ON_GATE_MS);
  };
  ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => addEventListener(t, restartStillnessTimer, { passive: true }));
  restartStillnessTimer();

  document.addEventListener("lz-dian", strikeQingIfSoundOn);
})();
