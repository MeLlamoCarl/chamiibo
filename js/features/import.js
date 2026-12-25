/* Import .bin files or a ZIP with folders, with a report at the end. */
import { $, esc, toast, hideToast, onFiles } from "../ui/dom.js";
import { readZip } from "../core/zip.js";
import { importDumps } from "../data/importer.js";

const overlay = `
  <dialog id="report">
    <form method="dialog" class="sheet">
      <h2>Import finished</h2>
      <ul id="rep-counts" class="counts"></ul>
      <details id="rep-skipped" class="dumps"><summary>Skipped files</summary><ul id="rep-list"></ul></details>
      <button class="btn primary wide" value="close">Done</button>
    </form>
  </dialog>`;

async function importFiles(files) {
  const list = [], bad = [];
  for (const f of files) {
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const zip = /\.zip$/i.test(f.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
      if (zip) { toast(`Opening ${f.name}…`); list.push(...await readZip(bytes)); }
      else list.push({ path: f.name, bytes });
    } catch (e) { bad.push({ path: f.name, message: e.message }); }
  }
  if (!list.length && !bad.length) return toast("No .bin files in that ZIP");
  let res;
  try { res = await importDumps(list, (n, t) => toast(`Importing ${n} of ${t}…`)); }
  catch (e) { return toast(`Import failed: ${e?.message || e}`); }
  res.errors.unshift(...bad);
  if (list.length === 1 && !res.errors.length) return toast(res.same ? "Already in your library" : res.updated ? "Amiibo updated" : "Amiibo imported");
  report(res);
}

function report(r) {
  $("#rep-counts").innerHTML = [[r.added, "new"], [r.updated, "updated"], [r.same, "unchanged"], [r.errors.length, "skipped"]]
    .map(([n, l]) => `<li><b>${n}</b><span>${l}</span></li>`).join("");
  $("#rep-skipped").hidden = !r.errors.length;
  $("#rep-skipped").open = false;
  $("#rep-list").innerHTML = r.errors.slice(0, 200).map((e) => `<li><b>${esc(e.path)}</b> ${esc(e.message)}</li>`).join("");
  hideToast();
  $("#report").showModal();
}

export default {
  id: "import",
  action: `<label class="btn primary">Import<input id="import" type="file" accept=".bin,.zip,application/zip,application/octet-stream" multiple hidden></label>`,
  settings: `
    <div class="card">
      <h2>Import many at once</h2>
      <p>Keep your dumps in folders the way you like, compress the main folder and tap <b>Import</b> to pick the <b>.zip</b>. Your folders become a filter.</p>
      <p class="small">Added more dumps? Import the new ZIP: amiibo you already have are not duplicated, and nothing is deleted.</p>
    </div>`,
  overlay,
  init() { onFiles("#import", importFiles); },
};
