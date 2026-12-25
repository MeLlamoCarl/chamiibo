/* Identify a figure or card: from the code the plugin gives, or from a .bin file. */
import { $, $$, esc, toast, onFiles, plural } from "../ui/dom.js";
import { setArt } from "../ui/art.js";
import { hex, unb64 } from "../core/bytes.js";
import { fix, modelId, uid, normalize, check, sameData } from "../core/dump.js";
import { parseAny } from "../core/codes.js";
import { unlock } from "../core/crypto.js";
import * as library from "../data/library.js";
import * as keys from "../data/retail.js";
import { info } from "../data/catalog.js";
import { importDumps } from "../data/importer.js";
import { openPlugin } from "../services/plugin.js";
import { emit } from "../app/bus.js";

const overlay = `
  <dialog id="identify">
    <form method="dialog" class="sheet">
      <button class="close" value="close" aria-label="Close">×</button>
      <h2>Identify an amiibo</h2>
      <div id="id-ask">
        <p class="muted small">Works with figures, amiibo cards and cards you already wrote.</p>
        <div class="row"><button class="btn primary id-run" data-run="identify" type="button">Read one</button><button class="btn id-run" data-run="identify-many" type="button">Read several</button></div>
        <div class="steps"><ol>
          <li>In Chameleon Ultra GUI tap <b>Run</b> and place the amiibo on the Chameleon</li>
          <li>Pick <b>Get the code for the Chamiibo web app</b> (or <b>Get one code</b>) and copy all the text</li>
          <li>Come back here and tap <b>Paste code</b></li>
        </ol><details><summary>The app does not start reading?</summary><p class="small">Links need the newest app and plugin 0.8.1. You can also open Plugins → <b>Chamiibo Ultra</b> → <b>Identify an amiibo</b> or <b>Identify several amiibo</b> (up to 50).</p></details></div>
        <div class="stack">
          <button id="id-paste" class="btn primary wide" type="button">Paste code</button>
          <textarea id="id-text" class="control" rows="2" placeholder="Or paste it here" aria-label="Amiibo code" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
          <label class="btn">Identify a .bin file<input id="id-file" type="file" accept=".bin,application/octet-stream" hidden></label>
        </div>
        <p id="id-error" class="error" role="alert" hidden></p>
      </div>
      <div id="id-batch" hidden>
        <p id="ib-summary" class="suggest"></p>
        <ul id="ib-list" class="picks"></ul>
        <button id="ib-add" class="btn primary wide" type="button"></button>
        <div class="row"><button class="btn" value="close">Not now</button></div>
      </div>
      <div id="id-result" hidden>
        <div id="id-art" class="art big"></div>
        <h3 id="id-name"></h3>
        <p id="id-meta" class="muted"></p>
        <p id="id-badges"></p>
        <p id="id-suggest" class="suggest" hidden></p>
        <button id="id-add" class="btn primary wide" type="button">Add to library</button>
        <button id="id-open" class="btn primary wide" type="button">Open in library</button>
        <div class="row"><button id="id-skip" class="btn" value="close">Not now</button><button id="id-again" class="btn" type="button">Identify another</button></div>
      </div>
    </form>
  </dialog>`;

let found = null; // { name, dump } shown in the dialog
let batch = []; // several read at once; amiibo you lack come ticked

function step(id) { for (const s of ["#id-ask", "#id-result", "#id-batch"]) $(s).hidden = s !== id; }

function ask() {
  found = null;
  $("#id-text").value = "";
  $("#id-error").hidden = true;
  step("#id-ask");
  if (!$("#identify").open) $("#identify").showModal();
}

/** What we know about a dump: catalog info, other dumps you have, and whether the keys accept it. */
async function inspect({ name, dump }, k) {
  fix(dump);
  const model = modelId(dump), i = info(model), others = library.dumpsOf(model);
  let bad = null;
  if (k) { try { await unlock(k, dump); } catch (e) { bad = e.message; } }
  return { name: i?.name || name, dump, model, i, others, bad, exact: others.some((d) => sameData(unb64(d.dump), dump)) };
}

async function identify(read) {
  try {
    const items = await read(), k = await keys.get();
    if (items.length > 1) return await showBatch(items, k);
    showOne(await inspect(items[0], k), !!k);
  } catch (e) {
    $("#id-error").textContent = e.name === "InvalidCharacterError" || /size/.test(e.message) ? "The code is incomplete: copy all of it" : e.message;
    $("#id-error").hidden = false;
  }
}

function showOne(x, hasKeys) {
  const { model, i, others, bad, exact, dump } = x;
  found = x;
  setArt($("#id-art"), model, { lazy: false });
  $("#id-name").textContent = x.name;
  $("#id-meta").textContent = [i?.amiiboSeries, i && i.gameSeries !== i.amiiboSeries && i.gameSeries, i?.type, !i && `Unknown model ${model}`, `UID ${hex(uid(dump), " ")}`].filter(Boolean).join(" · ");
  const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;
  $("#id-badges").innerHTML = (hasKeys ? (bad ? badge("bad", bad) : badge("ok", "Verified with keys")) : "") +
    (exact ? badge("ok", "In your library") : others.length ? badge("", `You have ${plural(others.length, "other dump")} of it`) : badge("", "Not in your library"));
  const canAdd = !exact && !bad;
  $("#id-suggest").textContent = others.length
    ? "You already have this amiibo. This is a different dump of it: keep it too?"
    : "You don't have this amiibo yet. Add it to your library?";
  $("#id-add").textContent = others.length ? "Add this dump too" : "Add to library";
  $("#id-add").classList.toggle("primary", !others.length);
  $("#id-suggest").hidden = $("#id-add").hidden = $("#id-skip").hidden = !canAdd;
  $("#id-open").hidden = !exact;
  step("#id-result");
}

async function showBatch(items, k) {
  batch = [];
  for (const item of items) {
    const x = await inspect(item, k);
    const have = x.others.length > 0 || batch.some((b) => b.model === x.model); // e.g. a figure and its card in the same batch
    const can = !x.bad && !x.exact, isNew = !x.bad && !have;
    batch.push({ ...x, can, isNew, on: isNew, state: x.bad || (x.exact ? "In your library" : have ? "Another dump of one you have" : "Not in your library") });
  }
  const n = batch.filter((x) => x.isNew).length;
  $("#ib-summary").textContent = `${batch.length} amiibo identified. ` + (n ? `You don't have ${n} of them yet. Add ${n === 1 ? "it" : "them"} to your library?` : "You already have all of them.");
  $("#ib-list").innerHTML = batch.map((x, i) => `<li><label><span class="art thumb"></span><span><b>${esc(x.name)}</b><small>${esc([x.i?.amiiboSeries, x.state].filter(Boolean).join(" · "))}</small></span><input type="checkbox" data-i="${i}"${x.on ? " checked" : ""}${x.can ? "" : " disabled"}></label></li>`).join("");
  $$("#ib-list .art").forEach((el, i) => setArt(el, batch[i].model, { lazy: false }));
  renderBatchButton();
  step("#id-batch");
}

function renderBatchButton() {
  const n = batch.filter((x) => x.on).length;
  $("#ib-add").textContent = n ? `Add ${n} to library` : "Nothing selected";
  $("#ib-add").disabled = !n;
  $("#ib-add").hidden = !batch.some((x) => x.can);
}

const asFile = (x) => ({ path: `${x.name.replace(/\//g, "-")}.bin`, bytes: x.dump });

async function addBatch() {
  const r = await importDumps(batch.filter((x) => x.on).map(asFile));
  $("#identify").close();
  toast(r.errors.length ? r.errors[0].message : `${r.added + r.updated} added to your library`);
}
async function addFound() {
  const r = await importDumps([asFile(found)]);
  if (r.errors.length) return toast(r.errors[0].message);
  toast(r.updated ? "Saved dump updated" : "Added to your library");
  openFound();
}
function openFound() {
  const d = library.dumpsOf(found.model).find((x) => sameData(unb64(x.dump), found.dump));
  $("#identify").close();
  if (d) emit("open-amiibo", { id: d.id });
}

async function readFile(f) {
  const dump = normalize(await f.arrayBuffer());
  check(dump);
  return [{ name: f.name.replace(/\.bin$/i, ""), dump }];
}

export default {
  id: "identify",
  action: `<button id="identify-btn" class="btn" type="button">Identify</button>`,
  overlay,
  init() {
    const fromCode = (text) => identify(() => parseAny(text));
    $("#identify-btn").addEventListener("click", ask);
    $("#id-again").addEventListener("click", ask);
    $$(".id-run").forEach((b) => b.addEventListener("click", () => openPlugin(`CHAMIIBORUN1|${b.dataset.run}`)));
    $("#id-paste").addEventListener("click", async () => {
      let text;
      try { text = await navigator.clipboard.readText(); } catch { return $("#id-text").focus(); } // no permission: paste by hand
      await fromCode(text);
    });
    $("#id-text").addEventListener("input", (e) => { if (e.target.value.trim()) fromCode(e.target.value); });
    onFiles("#id-file", (f) => identify(() => readFile(f)));
    $("#ib-list").addEventListener("change", (e) => { batch[e.target.dataset.i].on = e.target.checked; renderBatchButton(); });
    $("#ib-add").addEventListener("click", addBatch);
    $("#id-add").addEventListener("click", addFound);
    $("#id-open").addEventListener("click", openFound);
  },
};
