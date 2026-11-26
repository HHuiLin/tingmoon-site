(() => {
  const WEIXIN = "Lyric_HL";
  const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);
  const OPEN_WECHAT_AFTER_COPY = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && !IN_WECHAT;
  const LABEL = "联系微信";
  const keepNumberUnderButton = (btn, jiu) => {
    btn.textContent = "没复制成功";
    const note = jiu || Object.assign(document.createElement("span"), { className: "lx-hao" });
    note.textContent = `请手动记下 ${WEIXIN}`;
    if (!jiu) btn.after(note);
  };
  const copy = async (btn) => {
    const ok = await navigator.clipboard?.writeText(WEIXIN).then(() => true, () => false);
    const jiu = btn.parentElement.querySelector(".lx-hao");
    if (!ok) { keepNumberUnderButton(btn, jiu); return; }
    if (jiu) jiu.remove();
    btn.textContent = OPEN_WECHAT_AFTER_COPY ? "已复制微信号，正在打开微信" : IN_WECHAT ? "已复制微信号，到“添加朋友”里搜索" : "已复制微信号，打开微信搜索添加";
    clearTimeout(btn.timer);
    btn.timer = setTimeout(() => { btn.textContent = LABEL; }, 4000);
    if (OPEN_WECHAT_AFTER_COPY) location.href = "weixin://";
  };
  const fill = (el) => {
    const wx = el?.querySelector('[data-lx="wx"]');
    if (!wx || wx.onclick) return;
    wx.title = "复制微信号";
    wx.onclick = () => copy(wx);
    wx.hidden = false;
  };
  window.TmLianxi = { fill };
  const start = () => document.querySelectorAll(".lx").forEach(fill);
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
