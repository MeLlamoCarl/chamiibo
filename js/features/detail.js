/* Sheet of one amiibo: send, rename, download, delete, and choose among its dumps. */
import { $, esc, toast, download } from "../ui/dom.js";
import { setArt } from "../ui/art.js";
import { unb64 } from "../core/bytes.js";
import { payload } from "../core/codes.js";
import * as library from "../data/library.js";
import { info } from "../data/catalog.js";
import { sendCode } from "../services/plugin.js";
import { on } from "../app/bus.js";

const overlay = `
  <dialog id="sheet">
    <form method="dialog" class="sheet">
      <button class="close" value="close" aria-label="Close">×</button>
      <div id="sh-art" class="art big"></div>
      <h2 id="sh-name"></h2>
      <p id="sh-meta" class="muted"></p>
      <p id="sh-badges"></p>
      <button id="sh-send" class="btn primary wide" type="button">Send to Chameleon</button>
      <div id="sh-steps" class="steps" hidden>
        <p>In Chameleon Ultra GUI tap <b>Run</b>, then <b>OK</b>.</p>
        <a class="btn wide open-app">Open the app again</a>
        <details><summary>Did not work?</summary><p class="small">Close any message left open in the app (like <b>Plugin finished</b>) and open it again. Links need the newest app and plugin 0.8.1. The code is also copied: Plugins → <b>Chamiibo Ultra</b> → <b>Load amiibo into a slot</b> or <b>Write amiibo to a blank card</b> → <b>Paste from the Chamiibo web app</b>.</p></details>
      </div>
      <div id="sh-dumps" class="dumps" hidden>
        <div class="dumps-head"><b>Dumps of this amiibo</b><button id="sh-keep" class="btn" type="button">Keep only this one</button></div>
        <ul id="sh-dump-list"></ul>
      </div>
      <div class="row">
        <button id="sh-download" class="btn" type="button">Download .bin</button>
        <button id="sh-rename" class="btn" type="button">Rename</button>
        <button id="sh-delete" class="btn danger" type="button">Delete</button>
      </div>
    </form>
  </dialog>`;

let current = null;

function open(id) {
  current = library.get(id);
  if (!current) return;
  const i = info(current.model);
  setArt($("#sh-art"), current.model, { lazy: false });
  $("#sh-name").textContent = current.name;
  $("#sh-meta").textContent = [i?.amiiboSeries, i?.type, library.folderOf(current), `UID ${library.uidText(current)}`].filter(Boolean).join(" · ");
  $("#sh-badges").innerHTML = (current.verified ? `<span class="badge ok">Verified with keys</span>` : `<span class="badge">Not verified</span>`) +
    (current.fixed ? `<span class="badge warn">Password fixed</span>` : "");
  $("#sh-steps").hidden = true;
  renderDumps();
  if (!$("#sheet").open) $("#sheet").showModal();
}

function renderDumps() {
  const same = library.dumpsOf(current.model);
  $("#sh-dumps").hidden = same.length < 2;
  $("#sh-dump-list").innerHTML = same.length < 2 ? "" : same.map((d) => {
    const meta = [d.path || d.name, d.added && new Date(d.added).toLocaleDateString(), d.verified && "verified"].filter(Boolean).join(" · ");
    return `<li class="${d.id === current.id ? "on" : ""}"><button class="pick" type="button" data-id="${esc(d.id)}"><span class="uid">${esc(library.uidText(d))}</span><span class="dmeta">${esc(meta)}</span></button>` +
      `<button class="rm" type="button" data-id="${esc(d.id)}" aria-label="Delete this dump">×</button></li>`;
  }).join("");
}

async function removeDumps(ids, message) {
  const { id, model } = current;
  await library.remove(ids);
  toast(message);
  const left = library.dumpsOf(model);
  if (left.length) open((library.get(id) || left[0]).id); else $("#sheet").close();
}

export default {
  id: "detail",
  overlay,
  init() {
    on("open-amiibo", ({ id }) => open(id));
    $("#sh-send").addEventListener("click", async () => {
      if (await sendCode(payload(current.name, unb64(current.dump)))) $("#sh-steps").hidden = false;
    });
    $("#sh-dump-list").addEventListener("click", (e) => {
      const b = e.target.closest("button"), d = b && library.get(b.dataset.id);
      if (!d) return;
      if (b.classList.contains("pick")) open(d.id);
      else if (confirm(`Delete dump ${library.uidText(d)}?`)) removeDumps([d.id], "Dump deleted");
    });
    $("#sh-keep").addEventListener("click", () => {
      const extra = library.dumpsOf(current.model).filter((d) => d.id !== current.id).map((d) => d.id);
      if (extra.length && confirm(`Delete the other ${extra.length} dump(s) of this amiibo and keep UID ${library.uidText(current)}?`)) removeDumps(extra, `${extra.length} dump(s) deleted`);
    });
    $("#sh-download").addEventListener("click", () => download(`${current.name.replace(/[/\\:]/g, "-")}.bin`, unb64(current.dump)));
    $("#sh-rename").addEventListener("click", async () => {
      const name = prompt("Name", current.name)?.trim();
      if (!name) return;
      await library.save([{ ...current, name }]);
      open(current.id);
    });
    $("#sh-delete").addEventListener("click", async () => {
      if (!confirm(`Delete ${current.name} from this device?`)) return;
      await library.remove([current.id]);
      $("#sheet").close();
    });
  },
};
