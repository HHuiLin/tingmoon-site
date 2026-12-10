export const CHANNEL_PAGE = "https://t.me/s/lintingyi";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function plainText(html) {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
      if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? m;
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function firstLine(textHtml) {
  const bold = textHtml.match(/^\s*<b>([\s\S]*?)<\/b>/);
  return plainText(bold ? bold[1] : textHtml.split(/<br\s*\/?>/i)[0]);
}

function beijingDate(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const bj = new Date(t + 8 * 3600e3);
  return `${bj.getUTCMonth() + 1}/${bj.getUTCDate()}`;
}

export function parseChannelPosts(html, limit = 3) {
  const posts = [];
  for (const block of String(html).split('class="tgme_widget_message_wrap').slice(1)) {
    const id = block.match(/data-post="([A-Za-z0-9_]+\/\d+)"/)?.[1];
    const text = block.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const date = beijingDate(block.match(/<time datetime="([^"]+)"/)?.[1] ?? "");
    const title = text ? firstLine(text) : "";
    if (id && title && date) posts.push({ url: `https://t.me/${id}`, date, title });
  }
  return posts.slice(-limit).reverse();
}

export async function fetchChannelPosts({ url = CHANNEL_PAGE, timeoutMs = 6000, fetchImpl = fetch } = {}) {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return [];
    return parseChannelPosts(await res.text());
  } catch {
    return [];
  }
}
