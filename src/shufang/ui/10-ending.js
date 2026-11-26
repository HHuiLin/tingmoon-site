  window.tmYiBu("0px 0px -8% 0px");

  const tou = document.getElementById("tou");
  const STILL_ON_GATE_MS = 20000;
  let dengDai;
  const restartStillnessTimer = () => {
    clearTimeout(dengDai);
    dengDai = setTimeout(() => {
      if (scrollY < tou.offsetHeight && document.visibilityState === "visible" && !xiang.open) {
        tou.classList.add("jing");
        ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => removeEventListener(t, restartStillnessTimer));
      } else restartStillnessTimer();
    }, STILL_ON_GATE_MS);
  };
  ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => addEventListener(t, restartStillnessTimer, { passive: true }));
  restartStillnessTimer();

  banShu();
})();
