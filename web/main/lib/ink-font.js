export const INK_FAMILY = "LTY Ink";

export function loadInkFont(url, timeoutMs = 3000, Face = globalThis.FontFace, fonts = globalThis.document?.fonts) {
  if (!Face || !fonts) return Promise.resolve(false);
  const face = new Face(INK_FAMILY, `url(${url})`);
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs, false); });
  const loaded = face.load().then(() => true, () => false);
  return Promise.race([loaded, late]).then((ok) => {
    clearTimeout(timer);
    if (ok) fonts.add(face);
    return ok;
  });
}
