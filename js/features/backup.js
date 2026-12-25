/* Backup, restore and duplicate cleaning. */
import { $, toast, onFiles, download } from "../ui/dom.js";
import { hex, b64, unb64 } from "../core/bytes.js";
import { normalize, check, modelId, uid } from "../core/dump.js";
import * as library from "../data/library.js";
import * as catalog from "../data/catalog.js";
import { on } from "../app/bus.js";

function exportBackup() {
  const now = new Date().toISOString();
  download(`chamiibo-backup-${now.slice(0, 10)}.json`, JSON.stringify({ format: "chamiibo-backup", version: 1, exported: now, amiibo: library.all() }), "application/json");
}

/** Rebuilds a record from its dump: a backup is a file anyone could have edited. */
function restored(a) {
  const b = normalize(unb64(a.dump));
  check(b);
  const u = hex(uid(b)), ownId = new RegExp(`^${u}(-[0-9a-f]{8})?$`).test(a.id);
  return {
    id: ownId ? a.id : u, name: String(a.name || "Amiibo"), model: modelId(b), dump: b64(b), path: a.path ? String(a.path) : "",
    added: Number(a.added) || Date.now(), fixed: !!a.fixed, verified: typeof a.verified === "boolean" ? a.verified : null,
  };
}

async function restore(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.format !== "chamiibo-backup" || !Array.isArray(data.amiibo)) throw new Error("Not a Chamiibo backup");
    const good = [];
    for (const a of data.amiibo) { try { good.push(restored(a)); } catch { /* damaged entry: counted below */ } }
    await library.save(good);
    const bad = data.amiibo.length - good.length;
    toast(`${good.length} amiibo restored` + (bad ? `, ${bad} damaged ones skipped` : ""));
  } catch (e) { toast(e instanceof SyntaxError ? "Not a Chamiibo backup" : e.message); }
}

/** One dump per amiibo is kept (verified first, then the newest). Models the catalog does not know
    are never touched: they share an ID but can be different things, like the Happy Home items. */
function extras() {
  if (!catalog.loaded()) return [];
  return [...library.byModel()].filter(([model]) => !catalog.isUnknown(model)).flatMap(([, dumps]) => dumps.slice(1).map((d) => d.id));
}

function renderExtras() {
  const n = extras().length;
  $("#dedupe").disabled = !n;
  $("#dedupe-info").textContent = n ? `${n} extra dump(s) of amiibo you already have. Keeps one per amiibo (verified first, then newest). Export a backup first.` : "No duplicate dumps.";
}

async function renderStorage() {
  if (!navigator.storage?.persist) return;
  const persisted = await navigator.storage.persisted() || await navigator.storage.persist();
  $("#storage-status").textContent = persisted ? "Storage is persistent." : "Tip: add this site to your Home Screen so the browser keeps your library.";
}

export default {
  id: "backup",
  settings: `
    <div class="card">
      <h2>Backup</h2>
      <p>Your library lives only in this browser. Export a backup now and then.</p>
      <div class="row">
        <button id="backup-export" class="btn" type="button">Export backup</button>
        <label class="btn">Restore backup<input id="backup-import" type="file" accept=".json,application/json" hidden></label>
      </div>
      <p id="storage-status" class="muted small"></p>
    </div>
    <div class="card">
      <h2>Duplicates</h2>
      <p id="dedupe-info" class="muted"></p>
      <div class="row"><button id="dedupe" class="btn danger" type="button">Remove duplicate dumps</button></div>
    </div>`,
  init() {
    $("#backup-export").addEventListener("click", exportBackup);
    onFiles("#backup-import", restore);
    $("#dedupe").addEventListener("click", async () => {
      const ids = extras();
      if (!ids.length || !confirm(`Delete ${ids.length} duplicate dump(s)? One dump per amiibo is kept. This cannot be undone.`)) return;
      await library.remove(ids);
      toast(`${ids.length} duplicate dump(s) deleted`);
    });
    on("library", renderExtras);
    on("catalog", renderExtras);
    renderExtras();
    renderStorage();
  },
};
