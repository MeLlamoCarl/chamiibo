/* Puts the HTML of every feature in place and handles the tabs. */
import { $, $$ } from "../ui/dom.js";
import { emit } from "./bus.js";

export function mount(features) {
  const html = (part) => features.map((f) => f[part] || "").join("");
  const tabs = features.filter((f) => f.tab);
  $("#tabs").innerHTML = tabs.map((f, i) => `<button role="tab" id="tab-${f.id}" aria-controls="${f.id}" data-tab="${f.id}" aria-selected="${!i}">${f.tab.label}</button>`).join("");
  $("main").innerHTML = tabs.map((f, i) => `<section id="${f.id}" class="panel" role="tabpanel" aria-labelledby="tab-${f.id}"${i ? " hidden" : ""}>${f.view}</section>`).join("");
  for (const part of ["action", "banner", "settings"]) {
    const slot = $(`[data-slot="${part}"]`);
    if (slot) slot.outerHTML = html(part);
  }
  $("#overlays").innerHTML = html("overlay");
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); });
  for (const f of features) f.init?.();
  emit("ready"); // every feature is listening now: first render
}

const scroll = {}; // each tab keeps its place
export function showTab(id) {
  const from = $(".panel:not([hidden])");
  if (from.id === id) return;
  scroll[from.id] = scrollY;
  $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
  $$(".panel").forEach((p) => { p.hidden = p.id !== id; });
  scrollTo(0, scroll[id] || 0);
  emit("tab", { id });
}
