/* Amiibo tab: your dumps and the catalog in one list, with search and filters. */
import { $, esc, debounce } from "../ui/dom.js";
import { applyFacets, compareText } from "../ui/facets.js";
import { createGrid } from "../ui/grid.js";
import { setArt } from "../ui/art.js";
import * as library from "../data/library.js";
import * as catalog from "../data/catalog.js";
import { on, emit } from "../app/bus.js";

const FILTERS = ["#lib-game", "#lib-series", "#lib-type", "#lib-folder", "#lib-collection"];
const SORT = "name-asc";

const view = `
  <div class="toolbar">
    <input id="lib-search" class="control" type="search" placeholder="Search amiibo" aria-label="Search amiibo" autocomplete="off">
    <select id="lib-game" class="control" aria-label="Game series"><option value="">All games</option></select>
    <button id="lib-filter-btn" class="btn" type="button" aria-expanded="false" aria-controls="lib-filters">Filters<span id="lib-filter-count" class="count" hidden></span></button>
    <div class="actions"><i data-slot="action"></i></div>
  </div>
  <div id="lib-filters" class="drawer" hidden>
    <label class="field"><span>Amiibo series</span><select id="lib-series" class="control"><option value="">All series</option></select></label>
    <label class="field"><span>Type</span><select id="lib-type" class="control"><option value="">All types</option></select></label>
    <label class="field" id="lib-folder-field" hidden><span>Folder</span><select id="lib-folder" class="control"><option value="">All folders</option></select></label>
    <label class="field"><span>Collection</span><select id="lib-collection" class="control"><option value="">All</option><option value="owned">In library</option></select></label>
    <label class="field"><span>Sort</span><select id="lib-sort" class="control"><option value="name-asc">Name (A–Z)</option><option value="name-desc">Name (Z–A)</option><option value="added-desc">Recently added</option><option value="release-desc">Release (newest)</option><option value="release-asc">Release (oldest)</option></select></label>
    <button id="lib-reset" class="btn" type="button" hidden>Reset filters</button>
  </div>
  <i data-slot="banner"></i>
  <p id="lib-status" class="status-line" role="status">Loading catalog…</p>
  <p id="lib-empty" class="empty" hidden>No amiibo yet. Import the <b>.bin</b> dumps you made with TagMo or the Chameleon Ultra, or a <b>.zip</b> with all your folders.</p>
  <div id="lib-grid" class="grid"></div>
  <p id="lib-none" class="empty" hidden>No amiibo match these filters.</p>`;

/** Every folder of a tile's dumps plus the parents, so picking "Zelda" also covers "Zelda/BOTW". */
function folderKeys(dumps) {
  const out = new Set();
  for (const d of dumps) { const p = library.folderOf(d).split("/"); p.forEach((_, i) => out.add(p.slice(0, i + 1).join("/"))); }
  out.delete("");
  return [...out];
}

/** Dumps the catalog does not know (special items, homebrew) are named after their folder. */
function unknownName(dumps) {
  if (dumps.length === 1) return dumps[0].name;
  const folders = new Set(dumps.map(library.folderOf));
  return (folders.size === 1 && [...folders][0].split("/").pop()) || dumps[0].name;
}

const release = (i) => i.release?.na || i.release?.jp || i.release?.eu || i.release?.au || "";

/** One entry per amiibo you have (dumps of the same one share a tile), plus the catalog ones you lack. */
function buildEntries() {
  const list = [], groups = library.byModel();
  for (const [model, dumps] of groups) {
    const i = catalog.info(model) || {}, unknown = catalog.isUnknown(model), a = dumps[0];
    list.push({
      model, i, unknown, id: a.id, n: dumps.length, name: unknown ? unknownName(dumps) : a.name,
      sub: unknown ? "Not in the catalog" : i.amiiboSeries || "", folders: folderKeys(dumps),
      added: Math.max(...dumps.map((d) => d.added || 0)),
      collection: ["owned", a.verified ? "verified" : "unverified", unknown && "unknown"],
    });
  }
  for (const [model, i] of catalog.entries()) {
    if (!groups.has(model)) list.push({ model, i, id: null, n: 0, name: i.name, sub: i.amiiboSeries, folders: [], added: 0, collection: ["missing"] });
  }
  for (const e of list) {
    e.released = release(e.i);
    e.text = [e.name, e.i.name, e.i.character, e.i.amiiboSeries, e.i.gameSeries].join(" ").toLowerCase();
  }
  return list;
}

const byName = (a, b) => !!a.unknown - !!b.unknown || compareText(a.name, b.name);
const SORTS = {
  "name-asc": byName,
  "name-desc": (a, b) => !!a.unknown - !!b.unknown || compareText(b.name, a.name),
  "added-desc": (a, b) => b.added - a.added || byName(a, b),
  "release-desc": (a, b) => (b.released || "0").localeCompare(a.released || "0") || byName(a, b),
  "release-asc": (a, b) => (a.released || "9").localeCompare(b.released || "9") || byName(a, b),
};

const FACETS = [
  { sel: "#lib-game", all: "All games", keys: (e) => [e.i.gameSeries] },
  { sel: "#lib-series", all: "All series", keys: (e) => [e.i.amiiboSeries] },
  { sel: "#lib-type", all: "All types", keys: (e) => [e.i.type] },
  { sel: "#lib-folder", all: "All folders", keys: (e) => e.folders },
  { sel: "#lib-collection", all: "All", keys: (e) => e.collection,
    fixed: [["owned", "In library"], ["verified", "In library · verified"], ["unverified", "In library · not verified"], ["unknown", "In library · not in the catalog"], ["missing", "Not in library"]] },
];

let grid, entries = [], defaulted = false;

function createTile() {
  const el = document.createElement("button");
  el.type = "button";
  el.innerHTML = `<div class="art"></div><div class="name"></div><div class="sub"></div>`;
  return el;
}
function updateTile(el, e) {
  setArt(el.firstChild, e.model);
  const sig = `${e.id}|${e.name}|${e.sub}|${e.n}`;
  if (el._sig === sig) return;
  el._sig = sig;
  el.className = e.id ? "tile owned" : "tile dim";
  el.disabled = !e.id;
  if (e.id) el.dataset.id = e.id; else delete el.dataset.id;
  el.children[1].innerHTML = esc(e.name) + (e.n > 1 ? ` <span class="dup">×${e.n}</span>` : "");
  el.children[2].textContent = e.sub;
}

function refresh() { entries = buildEntries(); render(); }

function render({ reset = false } = {}) {
  // First time with a library: start on "In library" so your amiibo come first.
  if (!defaulted && library.size()) { $("#lib-collection").value = "owned"; defaulted = true; }
  const q = $("#lib-search").value.trim().toLowerCase(), sort = $("#lib-sort").value;
  const active = FILTERS.filter((s) => $(s).value).length + (sort !== SORT);
  $("#lib-filter-count").textContent = active;
  $("#lib-filter-count").hidden = $("#lib-reset").hidden = !active;
  $("#lib-folder-field").hidden = !entries.some((e) => e.folders.length);

  const items = applyFacets(entries, FACETS, (e) => !q || e.text.includes(q)).sort(SORTS[sort]);
  grid.show(items, { reset });
  const owned = library.byModel().size, dumps = library.size();
  if (entries.length) $("#lib-status").textContent = `${items.length} amiibo · ${owned} in your library` + (dumps > owned ? ` (${dumps} dumps)` : "");
  $("#lib-empty").hidden = dumps > 0;
  $("#lib-none").hidden = items.length > 0 || !entries.length;
  emit("shown", { ids: items.filter((e) => e.id).map((e) => e.id) });
}

export default {
  id: "library",
  tab: { label: "Amiibo" },
  view,
  init() {
    grid = createGrid($("#lib-grid"), { key: (e) => e.model, create: createTile, update: updateTile });
    const filter = () => render({ reset: true });
    $("#lib-search").addEventListener("input", debounce(filter, 120));
    $("#lib-search").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); }); // hides the on-screen keyboard
    [...FILTERS, "#lib-sort"].forEach((s) => $(s).addEventListener("change", filter));
    $("#lib-filter-btn").addEventListener("click", (e) => {
      const drawer = $("#lib-filters");
      drawer.hidden = !drawer.hidden;
      e.currentTarget.setAttribute("aria-expanded", String(!drawer.hidden));
    });
    $("#lib-reset").addEventListener("click", () => {
      FILTERS.forEach((s) => { $(s).value = ""; });
      $("#lib-sort").value = SORT;
      filter();
    });
    $("#lib-grid").addEventListener("click", (e) => { const t = e.target.closest(".tile.owned"); if (t) emit("tile", { id: t.dataset.id }); });
    on("library", refresh);
    on("catalog", refresh);
    on("catalog-error", () => { if (!catalog.loaded()) $("#lib-status").textContent = "Catalog unavailable offline. Your library still works."; });
    on("ready", refresh);
  },
};
