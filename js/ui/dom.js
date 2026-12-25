export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

let timer;
export function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(timer); timer = setTimeout(hideToast, 2600);
}
export const hideToast = () => $("#toast").classList.remove("show");

export function debounce(fn, ms) {
  let t;
  return () => { clearTimeout(t); t = setTimeout(fn, ms); };
}

/** Calls fn(file) or fn([files]) and lets the same file be picked again. */
export function onFiles(sel, fn) {
  $(sel).addEventListener("change", (e) => {
    const files = [...e.target.files]; e.target.value = "";
    if (files.length) fn(e.target.multiple ? files : files[0]);
  });
}

export function download(name, bytes, type = "application/octet-stream") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
