/* Chamiibo web app: local amiibo library (IndexedDB) + AmiiboAPI catalog +
   hand-off to the Chamiibo Ultra plugin by copy/paste. Nothing leaves the device. */
(function () {
  "use strict";
  const VERSION = "chamiibo-v21"; // keep equal to sw.js VERSION
  const C = window.ChamiiboCore;
  const API = "https://www.amiiboapi.org/api/amiibo/";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- IndexedDB ---------- */
  let dbp;
  function db() {
    return (dbp ||= new Promise((res, rej) => {
      const r = indexedDB.open("chamiibo", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("amiibo", { keyPath: "id" }); r.result.createObjectStore("kv"); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); const s = t.objectStore(store); let out;
      Promise.resolve(fn(s)).then((v) => (out = v));
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
    });
  }
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = () => tx("amiibo", "readonly", (s) => req(s.getAll()));
  const put = (a) => tx("amiibo", "readwrite", (s) => req(s.put(a)));
  const del = (id) => tx("amiibo", "readwrite", (s) => req(s.delete(id)));
  const kvGet = (k) => tx("kv", "readonly", (s) => req(s.get(k)));
  const kvSet = (k, v) => tx("kv", "readwrite", (s) => req(v === undefined ? s.delete(k) : s.put(v, k)));

  /* ---------- UI helpers ---------- */
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }
  const imgUrl = (model) => `https://raw.githubusercontent.com/N3evin/AmiiboAPI/master/images/icon_${model.slice(0, 8)}-${model.slice(8)}.png`;

  /* ---------- Catalog ---------- */
  let catalog = null; // Map model -> info
  async function loadCatalog() {
    try {
      const cached = await kvGet("catalog");
      if (cached) catalog = new Map(cached.map((a) => [a.head + a.tail, a]));
      cats = cats || (await kvGet("cats")) || null;
      const r = await fetch(API, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const list = (await r.json()).amiibo.map(({ head, tail, name, character, amiiboSeries, gameSeries, type, image, release }) => ({ head, tail, name, character, amiiboSeries, gameSeries, type, image, release }));
      await kvSet("catalog", list);
      // Category lists come from the AmiiboAPI category endpoints (names deduped: gameseries repeats names per key).
      try {
        const base = API.replace(/amiibo\/$/, "");
        const [series, games, types] = await Promise.all(["amiiboseries", "gameseries", "type"].map(async (e) => {
          const res = await fetch(base + e + "/", { cache: "no-cache" });
          if (!res.ok) throw new Error(res.status);
          return [...new Set((await res.json()).amiibo.map((x) => x.name))];
        }));
        cats = { series, games, types };
        await kvSet("cats", cats);
      } catch { /* keep cached or derived lists */ }
      catalog = new Map(list.map((a) => [a.head + a.tail, a]));
    } catch (e) {
      if (!catalog) { $("#lib-status").textContent = "Catalog unavailable offline. Your library still works."; return; }
    }
    renderCatalog(); renderLibrary();
  }
  const info = (model) => catalog?.get(model);

  function releaseDate(rel) {
    if (!rel) return "";
    return rel.na || rel.jp || rel.eu || rel.au || "";
  }

  let cats = null; // { series, games, types } from AmiiboAPI category endpoints

  /* Faceted filters: each select's counts are computed over the items that pass every OTHER
     filter (and the search). Options with 0 matches stay listed but disabled (grayed out). */
  function facetRender(items, facets, matchesSearch) {
    const vals = facets.map((f) => $(f.sel).value);
    const pass = (it, skip) => matchesSearch(it) && facets.every((f, i) => i === skip || !vals[i] || f.test(it, vals[i]));
    facets.forEach((f, i) => {
      const sel = $(f.sel), cur = vals[i];
      const pool = items.filter((it) => pass(it, i));
      const count = new Map();
      pool.forEach((it) => f.keys(it).forEach((k) => k && count.set(k, (count.get(k) || 0) + 1)));
      let opts;
      if (f.fixed) opts = f.fixed;
      else {
        const all = new Set(items.flatMap((it) => f.keys(it)).filter(Boolean)); // every name present in this tab
        (f.api || []).forEach((n) => all.add(n)); // plus every AmiiboAPI category name
        opts = [...all].sort((x, y) => x.localeCompare(y)).map((n) => [n, n]);
      }
      sel.innerHTML = `<option value="">${esc(f.all)} (${pool.length})</option>` + opts.map(([v, label]) => {
        const n = count.get(v) || 0;
        return `<option value="${esc(v)}"${n || v === cur ? "" : " disabled"}>${esc(label)} (${n})</option>`;
      }).join("");
      sel.value = cur;
    });
    return items.filter((it) => pass(it, -1));
  }
  const one = (v) => [v];

  function updateFilterBadge(prefix, count) {
    const badge = $(`#${prefix}-filter-count`);
    badge.textContent = count;
    badge.hidden = count === 0;
    $(`#${prefix}-reset`).hidden = count === 0;
  }

  function sortItems(items, mode, getName, getRelease, getAdded) {
    return items.sort((a, b) => {
      if (mode === "name-desc") return getName(b).localeCompare(getName(a));
      if (mode === "added-desc" && getAdded) return (getAdded(b) || 0) - (getAdded(a) || 0);
      if (mode === "release-desc") return (getRelease(b) || "0000").localeCompare(getRelease(a) || "0000") || getName(a).localeCompare(getName(b));
      if (mode === "release-asc") return (getRelease(a) || "9999").localeCompare(getRelease(b) || "9999") || getName(a).localeCompare(getName(b));
      return getName(a).localeCompare(getName(b));
    });
  }

  /* ---------- Amiibo (library + catalog in one list) ---------- */
  let owned = new Set();
  let lib = [];
  let collectionDefaulted = false;
  const renderCatalog = () => renderLibrary();
  async function renderLibrary() {
    lib = await all();
    owned = new Set(lib.map((a) => a.model));
    // First load with a library: start on "In library" so your amiibo come first.
    if (!collectionDefaulted && lib.length) { $("#lib-collection").value = "owned"; collectionDefaulted = true; }
    const q = $("#lib-search").value.trim().toLowerCase();
    const sort = $("#lib-sort").value;
    const active = ["#lib-series", "#lib-game", "#lib-type", "#lib-collection"].filter((id) => $(id).value).length + (sort !== "name-asc" ? 1 : 0);
    updateFilterBadge("lib", active);
    // One entry per saved dump, plus every catalog amiibo you do not have yet.
    // Several dumps of the same amiibo (different UIDs) show as one tile with a count.
    const byModel = new Map();
    for (const d of lib) { const g = byModel.get(d.model); g ? g.push(d) : byModel.set(d.model, [d]); }
    const entries = [...byModel.values()].map((g) => {
      g.sort((x, y) => (y.verified ? 1 : 0) - (x.verified ? 1 : 0) || (y.added || 0) - (x.added || 0));
      return { a: g[0], n: g.length, i: info(g[0].model) || {} };
    });
    if (catalog) for (const [m, i] of catalog) if (!owned.has(m)) entries.push({ a: null, i, m });
    const coll = (e) => (e.a ? ["owned", e.a.verified ? "verified" : "unverified"] : ["missing"]);
    const items = facetRender(entries, [
      { sel: "#lib-series", all: "All series", keys: (e) => one(e.i.amiiboSeries), test: (e, v) => e.i.amiiboSeries === v, api: cats?.series },
      { sel: "#lib-game", all: "All games", keys: (e) => one(e.i.gameSeries), test: (e, v) => e.i.gameSeries === v, api: cats?.games },
      { sel: "#lib-type", all: "All types", keys: (e) => one(e.i.type), test: (e, v) => e.i.type === v, api: cats?.types },
      { sel: "#lib-collection", all: "All", fixed: [["owned", "In library"], ["verified", "In library · verified"], ["unverified", "In library · not verified"], ["missing", "Not in library"]],
        keys: coll, test: (e, v) => coll(e).includes(v) },
    ], (e) => !q || `${e.a?.name || ""} ${e.i.name || ""} ${e.i.character || ""} ${e.i.amiiboSeries || ""} ${e.i.gameSeries || ""}`.toLowerCase().includes(q));
    const nm = (e) => e.a?.name || e.i.name || "";
    sortItems(items, sort, nm, (e) => releaseDate(e.i.release), (e) => e.a?.added || 0);
    $("#lib-status").textContent = catalog || lib.length
      ? `${items.length} amiibo · ${byModel.size} in your library` + (lib.length > byModel.size ? ` (${lib.length} dumps)` : "")
      : "Loading catalog…";
    $("#lib-empty").hidden = lib.length > 0;
    $("#lib-grid").innerHTML = items.slice(0, 300).map((e) => {
      if (e.a) return `<button type="button" class="tile owned" data-id="${esc(e.a.id)}"><div class="art"><img loading="lazy" src="${esc(e.i.image || imgUrl(e.a.model))}" alt="" onerror="this.outerHTML='<div class=ph>?</div>'"></div><div class="name">${esc(e.a.name)}${e.n > 1 ? ` <span class="dup">×${e.n}</span>` : ""}</div><div class="sub">${esc(e.i.amiiboSeries || "Unknown amiibo")}</div></button>`;
      return `<div class="tile dim"><div class="art"><img loading="lazy" src="${esc(e.i.image)}" alt=""></div><div class="name">${esc(e.i.name)}</div><div class="sub">${esc(e.i.amiiboSeries)}</div></div>`;
    }).join("") + (items.length > 300 ? `<p class="empty">Showing 300 of ${items.length}. Refine the search or filters.</p>`
      : items.length ? "" : `<p class="empty">No amiibo match these filters.</p>`);
  }

  async function keys() {
    const k = await kvGet("keys");
    try { return k ? C.parseKeys(k) : null; } catch { return null; }
  }

  async function addDump(bytes, fileName) {
    const b = C.normalize(bytes); C.check(b);
    const fixed = C.fix(b);
    let verified = null;
    const k = await keys();
    if (k) { await C.unlock(k, b); verified = true; } // throws on bad HMAC
    const model = C.modelId(b);
    const uidHex = C.hex(C.uid(b));
    const name = info(model)?.name || fileName.replace(/\.bin$/i, "");
    await put({ id: uidHex, name, model, dump: C.b64(b), fixed, verified, added: Date.now() });
    return { name, fixed, verified };
  }

  async function onImport(files) {
    let ok = 0; const errs = [];
    for (const f of files) {
      try { await addDump(new Uint8Array(await f.arrayBuffer()), f.name); ok++; }
      catch (e) { errs.push(`${f.name}: ${e.message}`); }
    }
    await renderLibrary(); renderCatalog();
    toast(errs.length ? `${ok} imported · ${errs.length} failed: ${errs[0]}` : `${ok} amiibo imported`);
  }

  /* ---------- Detail sheet ---------- */
  let current = null;
  function openSheet(id) {
    current = lib.find((a) => a.id === id); if (!current) return;
    const i = info(current.model);
    $("#sh-img").src = i?.image || imgUrl(current.model);
    $("#sh-name").textContent = current.name;
    $("#sh-meta").textContent = [i?.amiiboSeries, i?.type, `UID ${C.hex(C.fromHex(current.id), " ")}`].filter(Boolean).join(" · ");
    $("#sh-badges").innerHTML =
      (current.verified ? `<span class="badge ok">Verified with keys</span>` : `<span class="badge">Not verified</span>`) +
      (current.fixed ? `<span class="badge warn">Password fixed</span>` : "");
    $("#sh-steps").hidden = true;
    renderDumps();
    if (!$("#sheet").open) $("#sheet").showModal();
  }

  // All dumps sharing the current amiibo model: pick which one is active, delete extras.
  function renderDumps() {
    const same = lib.filter((d) => d.model === current.model)
      .sort((x, y) => (y.verified ? 1 : 0) - (x.verified ? 1 : 0) || (y.added || 0) - (x.added || 0));
    $("#sh-dumps").hidden = same.length < 2;
    if (same.length < 2) return;
    $("#sh-dump-list").innerHTML = same.map((d) => {
      const on = d.id === current.id;
      const when = d.added ? new Date(d.added).toLocaleDateString() : "";
      return `<li class="${on ? "on" : ""}"><button class="pick" value="" data-id="${esc(d.id)}">` +
        `<span class="uid">${esc(C.hex(C.fromHex(d.id), " "))}</span>` +
        `<span class="dmeta">${esc(d.name)}${when ? " · " + esc(when) : ""}${d.verified ? " · verified" : ""}</span></button>` +
        `<button class="rm" value="" data-id="${esc(d.id)}" aria-label="Delete this dump">×</button></li>`;
    }).join("");
  }
  async function deleteDumps(ids) {
    for (const id of ids) await del(id);
    await renderLibrary();
    const left = lib.filter((d) => d.model === current.model);
    if (!left.length) { $("#sheet").close(); return; }
    openSheet((left.find((d) => d.id === current.id) || left[0]).id);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove(); return ok;
    }
  }

  async function send(e) {
    e.preventDefault();
    const ok = await copy(C.payload(current.name, C.unb64(current.dump)));
    $("#sh-steps").hidden = !ok;
    toast(ok ? "Copied: paste it in the Chamiibo Ultra plugin" : "Could not copy");
  }

  function download(name, bytes, type = "application/octet-stream") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- Settings ---------- */
  async function renderKeys() {
    const k = await keys();
    $("#keys-status").textContent = k ? "Keys loaded on this device." : "No keys loaded.";
    $("#keys-forget").hidden = !k;
    $("#keys-copy").hidden = !k;
  }
  async function onKeys(file) {
    try {
      const raw = new Uint8Array(await file.arrayBuffer()); const k = C.parseKeys(raw);
      const first = (await all())[0];
      if (first) await C.unlock(k, C.unb64(first.dump));
      await kvSet("keys", raw);
      let n = 0;
      for (const a of await all()) {
        try { await C.unlock(k, C.unb64(a.dump)); a.verified = true; } catch { a.verified = false; }
        await put(a); n++;
      }
      toast(n ? `Keys OK · ${n} amiibo checked` : "Keys saved"); renderKeys(); renderLibrary();
    } catch (e) { toast(e.message); }
  }
  async function exportBackup() {
    const data = { format: "chamiibo-backup", version: 1, exported: new Date().toISOString(), amiibo: await all() };
    download(`chamiibo-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data), "application/json");
  }
  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.format !== "chamiibo-backup") throw new Error("Not a Chamiibo backup");
      let n = 0;
      for (const a of data.amiibo) { const b = C.normalize(C.unb64(a.dump)); C.check(b); await put(a); n++; }
      toast(`${n} amiibo restored`); renderLibrary(); renderCatalog();
    } catch (e) { toast(e.message); }
  }
  async function renderStorage() {
    if (!navigator.storage?.persist) return;
    const persisted = await navigator.storage.persisted() || await navigator.storage.persist();
    $("#storage-status").textContent = persisted ? "Storage is persistent." : "Tip: add this site to your Home Screen so the browser keeps your library.";
  }

  /* ---------- Wiring ---------- */
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-selected", x === b));
    document.querySelectorAll(".panel").forEach((p) => (p.hidden = p.id !== b.dataset.tab));
  }));
  $("#import").addEventListener("change", (e) => { onImport([...e.target.files]); e.target.value = ""; });
  function wireFilters(prefix, render, defaultSort) {
    const btn = $(`#${prefix}-filter-btn`), drawer = $(`#${prefix}-filters`);
    btn.addEventListener("click", () => {
      const open = drawer.hidden;
      drawer.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    });
    $(`#${prefix}-reset`).addEventListener("click", () => {
      [...drawer.querySelectorAll("select"), $(`#${prefix}-game`)].forEach((s) => (s.value = s.id.endsWith("-sort") ? defaultSort : ""));
      render();
    });
  }
  wireFilters("lib", renderLibrary, "name-asc");
  $("#lib-search").addEventListener("input", renderLibrary);
  ["#lib-series", "#lib-game", "#lib-type", "#lib-collection", "#lib-sort"].forEach((id) => $(id).addEventListener("change", renderLibrary));
  $("#lib-grid").addEventListener("click", (e) => { const t = e.target.closest(".tile.owned"); if (t) openSheet(t.dataset.id); });
  $("#sh-send").addEventListener("click", send);
  $("#sh-dump-list").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    e.preventDefault();
    if (b.classList.contains("pick")) { openSheet(b.dataset.id); return; }
    const d = lib.find((x) => x.id === b.dataset.id);
    if (d && confirm(`Delete dump ${C.hex(C.fromHex(d.id), " ")}?`)) { await deleteDumps([d.id]); toast("Dump deleted"); }
  });
  $("#sh-keep").addEventListener("click", async (e) => {
    e.preventDefault();
    const extra = lib.filter((d) => d.model === current.model && d.id !== current.id).map((d) => d.id);
    if (extra.length && confirm(`Delete the other ${extra.length} dump(s) of this amiibo and keep UID ${C.hex(C.fromHex(current.id), " ")}?`)) {
      await deleteDumps(extra); toast(`${extra.length} dump(s) deleted`);
    }
  });
  $("#sh-download").addEventListener("click", (e) => { e.preventDefault(); download(`${current.name}.bin`, C.unb64(current.dump)); });
  $("#sh-rename").addEventListener("click", async (e) => {
    e.preventDefault(); const n = prompt("Name", current.name);
    if (n && n.trim()) { current.name = n.trim(); await put(current); $("#sh-name").textContent = current.name; renderLibrary(); }
  });
  $("#sh-delete").addEventListener("click", async (e) => {
    e.preventDefault();
    if (confirm(`Delete ${current.name} from this device?`)) { await del(current.id); $("#sheet").close(); renderLibrary(); renderCatalog(); }
  });
  $("#keys-file").addEventListener("change", (e) => { if (e.target.files[0]) onKeys(e.target.files[0]); e.target.value = ""; });
  $("#keys-copy").addEventListener("click", async () => {
    const raw = await kvGet("keys"); if (!raw) return;
    toast((await copy("CHAMIIBOKEYS1|" + C.b64(new Uint8Array(raw)))) ? "Keys copied: paste them in Chamiibo Ultra → Set up amiibo keys" : "Could not copy");
  });
  $("#keys-forget").addEventListener("click", async () => { await kvSet("keys", undefined); renderKeys(); toast("Keys removed"); });
  $("#backup-export").addEventListener("click", exportBackup);
  // Keep one dump per amiibo model: verified first, then the most recent.
  function duplicatesToDelete() {
    const groups = new Map();
    for (const d of lib) { const g = groups.get(d.model); g ? g.push(d) : groups.set(d.model, [d]); }
    const extra = [];
    for (const g of groups.values()) {
      g.sort((x, y) => (y.verified ? 1 : 0) - (x.verified ? 1 : 0) || (y.added || 0) - (x.added || 0));
      extra.push(...g.slice(1).map((d) => d.id));
    }
    return extra;
  }
  function renderDedupe() {
    const n = duplicatesToDelete().length;
    $("#dedupe").disabled = n === 0;
    $("#dedupe-info").textContent = n ? `${n} extra dump(s) of amiibo you already have. Keeps one per amiibo (verified first, then newest). Export a backup first.` : "No duplicate dumps.";
  }
  $("#dedupe").addEventListener("click", async () => {
    await renderLibrary();
    const extra = duplicatesToDelete();
    if (!extra.length) return renderDedupe();
    if (!confirm(`Delete ${extra.length} duplicate dump(s)? One dump per amiibo is kept. This cannot be undone.`)) return;
    for (const id of extra) await del(id);
    await renderLibrary(); renderStorage(); renderDedupe();
    toast(`${extra.length} duplicate dump(s) deleted`);
  });
  document.querySelector('.tabs button[data-tab="settings"]').addEventListener("click", async () => { await renderLibrary(); renderDedupe(); });
  $("#backup-import").addEventListener("change", (e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; });

  const MKT = "https://github.com/MeLlamoCarl/chamiibo";
  function showTab(name) { document.querySelector(`.tabs button[data-tab="${name}"]`).click(); }
  $("#mkt-copy").addEventListener("click", async () => toast((await copy(MKT)) ? "Address copied" : MKT));
  $("#setup-go").addEventListener("click", () => { showTab("settings"); $("#setup").scrollIntoView({ behavior: "smooth" }); });
  $("#setup-hide").addEventListener("click", () => { localStorage.setItem("chamiibo.setupDone", "1"); $("#setup-banner").hidden = true; });
  $("#setup-banner").hidden = localStorage.getItem("chamiibo.setupDone") === "1";

  $("#app-version").textContent = VERSION.replace("chamiibo-", "");
  if ("serviceWorker" in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
    // A new deploy took over: reload once so the page runs the new code.
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) location.reload(); });
  }
  renderLibrary(); renderKeys(); renderStorage(); loadCatalog();
  window.__chamiibo = { addDump, all, renderLibrary }; // test hook
})();
