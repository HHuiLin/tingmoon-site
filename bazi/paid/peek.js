// 没付款时只发一段话的第一句。下面糊住的部分由页面样式生成，正文不出服务器。
export function firstSay(text) {
  const m = String(text || "").trim().match(/^[^。；！？]*[。；！？]?/);
  return (m ? m[0] : "").slice(0, 48);
}
