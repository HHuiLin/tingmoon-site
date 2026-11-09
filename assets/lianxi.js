/* 联系渠道：主站首页、书房、颐养和八字站共用。
   页面里先写好 .lx 这一块（联系我：微信、Telegram），里面带 data-lx="wx" 的“联系微信”按钮由这个脚本接上：
   点一下复制微信号（页面上不直接显示）；在手机浏览器里，复制完直接打开微信，到“添加朋友”里粘贴搜索；
   本来就在微信里、或在电脑上，只复制。复制失败时才把微信号写出来，让人手动记下。
   微信号只在这里写一处。
     TmLianxi.fill(el)   后来才画出来的元素（八字站是 React 画的）自己调用一次 */
(() => {
  const WEIXIN = "Lyric_HL"; // 和八字站 wrangler.jsonc 里的 SUPPORT_WECHAT 保持一致
  const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);
  const JUMP = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && !IN_WECHAT;
  const LABEL = "联系微信";
  const copy = async (btn) => {
    const ok = await navigator.clipboard?.writeText(WEIXIN).then(() => true, () => false);
    const jiu = btn.parentElement.querySelector(".lx-hao");
    if (!ok) {
      /* 失败时号码留在按钮下面，不几秒就收回去，不然来不及记 */
      btn.textContent = "没复制成功";
      const note = jiu || Object.assign(document.createElement("span"), { className: "lx-hao" });
      note.textContent = `请手动记下 ${WEIXIN}`;
      if (!jiu) btn.after(note);
      return;
    }
    if (jiu) jiu.remove();
    btn.textContent = JUMP ? "已复制微信号，正在打开微信" : IN_WECHAT ? "已复制微信号，到“添加朋友”里搜索" : "已复制微信号，打开微信搜索添加";
    clearTimeout(btn.timer);
    btn.timer = setTimeout(() => { btn.textContent = LABEL; }, 4000);
    if (JUMP) location.href = "weixin://"; // 系统会先问“要打开微信吗”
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
