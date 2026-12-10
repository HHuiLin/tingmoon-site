function isEditable(node) {
  if (!node) return false;
  const el = node.nodeType === 1 ? node : node.parentElement;
  if (!el) return false;
  return Boolean(el.closest('input, textarea, select, [contenteditable="true"], [data-selectable="true"]'));
}

export function installCopyGuard() {
  if (typeof document === "undefined") return () => {};

  const onCopyOrCut = (e) => {
    if (isEditable(e.target) || isEditable(document.activeElement)) return;
    e.preventDefault();
  };

  const onSelectStart = (e) => {
    if (isEditable(e.target)) return;
    e.preventDefault();
  };

  document.addEventListener("copy", onCopyOrCut);
  document.addEventListener("cut", onCopyOrCut);
  document.addEventListener("selectstart", onSelectStart);

  return () => {
    document.removeEventListener("copy", onCopyOrCut);
    document.removeEventListener("cut", onCopyOrCut);
    document.removeEventListener("selectstart", onSelectStart);
  };
}
