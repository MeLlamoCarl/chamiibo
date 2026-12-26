/* Pick several amiibo and send them to the plugin as a queue. */
import { $, $$, esc, toast } from "../ui/dom.js";
import { unb64 } from "../core/bytes.js";
import { batchPayload, BATCH_MAX } from "../core/codes.js";
import * as library from "../data/library.js";
import { sendCode } from "../services/plugin.js";
import { on, emit } from "../app/bus.js";

const overlay = `
  <div id="select-bar" class="bottom-bar" hidden>
    <span id="select-count"></span>
    <button id="select-all" class="btn" type="button">Select all</button>
    <button id="select-cancel" class="btn" type="button">Cancel</button>
    <button id="select-send" class="btn primary" type="button">Send to Chameleon</button>
  </div>
  <dialog id="sent">
    <form method="dialog" class="sheet">
      <h2 id="sent-title"></h2>
      <ol id="sent-list" class="sent-list"></ol>
      <div class="steps"><ol><li>In Chameleon Ultra GUI tap <b>Run</b>, then <b>OK</b></li><li>Tap your Switch: the next one loads by itself</li><li>Press a button on the Chameleon to pause and pick any. Closed it? Run the plugin and choose <b>Resume</b></li></ol>
        <a class="btn wide open-app">Open the app again</a>
        <details><summary>Did not work?</summary><p class="small">Close any message left open in the app (like <b>Plugin finished</b>) and open it again. Links need the newest app and plugin 0.8.1. The code is also copied: Plugins → <b>Chamiibo Ultra</b> → <b>Use several amiibo in turn</b>, and paste.</p></details></div>
      <button class="btn primary wide" value="close">Done</button>
    </form>
  </dialog>`;

let selecting = false;
let shown = []; // dump ids that pass the current search and filters, in screen order
const picked = new Set(); // dump ids in the order they were tapped

function setSelecting(value) {
  selecting = value;
  if (!value) picked.clear();
  $("#select-btn").setAttribute("aria-pressed", String(value));
  document.body.classList.toggle("selecting", value);
  $("#select-bar").hidden = !value;
  render();
}

function toggle(id) {
  if (!picked.delete(id)) {
    if (picked.size >= BATCH_MAX) return toast(`Up to ${BATCH_MAX} at a time`);
    picked.add(id);
  }
  render();
}

// "All" means what the search and filters show, up to the batch limit.
const allPicked = () => shown.length > 0 && (shown.every((id) => picked.has(id)) || (picked.size >= BATCH_MAX && shown.some((id) => picked.has(id))));

function toggleAll() {
  if (allPicked()) shown.forEach((id) => picked.delete(id));
  else {
    for (const id of shown) if (picked.size < BATCH_MAX) picked.add(id);
    const left = shown.filter((id) => !picked.has(id)).length;
    if (left) toast(`Limit of ${BATCH_MAX} reached: ${left} left out`);
  }
  render();
}

function render() {
  const order = new Map([...picked].map((id, i) => [id, i + 1]));
  for (const t of $$("#lib-grid .tile.owned")) {
    const n = order.get(t.dataset.id);
    t.classList.toggle("picked", !!n);
    if (n) t.dataset.n = n; else delete t.dataset.n;
  }
  $("#select-count").textContent = picked.size ? `${picked.size} of ${BATCH_MAX}` : "Tap amiibo in the order you will use them";
  $("#select-send").disabled = !picked.size;
  $("#select-all").textContent = allPicked() ? "Unselect all" : `Select all (${shown.length})`;
  $("#select-all").disabled = !shown.length;
}

async function send() {
  const items = [...picked].map(library.get).filter(Boolean).map((d) => ({ name: d.name, dump: unb64(d.dump) }));
  if (!(await sendCode(batchPayload(items)))) return;
  $("#sent-title").textContent = `${items.length} amiibo ready`;
  $("#sent-list").innerHTML = items.map((i) => `<li>${esc(i.name)}</li>`).join("");
  setSelecting(false);
  $("#sent").showModal();
}

export default {
  id: "select",
  action: `<button id="select-btn" class="btn" type="button" aria-pressed="false">Select</button>`,
  overlay,
  init() {
    $("#select-btn").addEventListener("click", () => setSelecting(!selecting));
    $("#select-cancel").addEventListener("click", () => setSelecting(false));
    $("#select-all").addEventListener("click", toggleAll);
    $("#select-send").addEventListener("click", send);
    on("shown", ({ ids }) => { shown = ids; if (selecting) render(); });
    on("library", () => { for (const id of [...picked]) if (!library.get(id)) picked.delete(id); });
    on("tile", ({ id }) => (selecting ? toggle(id) : emit("open-amiibo", { id })));
    on("tab", () => { if (selecting) setSelecting(false); });
    // Tiles added while scrolling need their mark too.
    new MutationObserver(() => { if (selecting) render(); }).observe($("#lib-grid"), { childList: true });
  },
};
