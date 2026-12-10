export const GENGXIN_KINDS = ["上线", "改进", "下线"];

export function ymdText(ri) {
  const [y, m, d] = ri.split("-").map(Number);
  return `${y} 年 ${m} 月 ${d} 日`;
}

export function withAnchors(items) {
  const seen = new Map();
  const counts = new Map();
  for (const it of items) counts.set(it.ri, (counts.get(it.ri) || 0) + 1);
  return items.map((it) => {
    const n = (seen.get(it.ri) || 0) + 1;
    seen.set(it.ri, n);
    return { ...it, id: `${it.ri}-${counts.get(it.ri) - n + 1}` };
  });
}

export function groupByDay(items) {
  const days = [];
  for (const it of withAnchors(items)) {
    const last = days[days.length - 1];
    if (last && last.ri === it.ri) last.items.push(it);
    else days.push({ ri: it.ri, text: ymdText(it.ri), items: [it] });
  }
  return days;
}

function xml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function rssOf(items, { site, title, description }) {
  const rows = withAnchors(items)
    .map((it) => {
      const link = `${site}/gengxin#${it.id}`;
      const pub = new Date(`${it.ri}T00:00:00+08:00`).toUTCString();
      return `    <item>
      <title>${xml(it.ti)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <pubDate>${pub}</pubDate>
      <description>${xml(it.wen)}</description>
${it.biao.map((b) => `      <category>${xml(b)}</category>`).join("\n")}
    </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(title)}</title>
    <link>${site}/gengxin</link>
    <atom:link href="${site}/gengxin.xml" rel="self" type="application/rss+xml"/>
    <description>${xml(description)}</description>
    <language>zh-CN</language>
${rows}
  </channel>
</rss>
`;
}
