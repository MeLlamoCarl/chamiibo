/* Chamiibo web app: local amiibo library (IndexedDB) + AmiiboAPI catalog +
   hand-off to the Chamiibo Ultra plugin by copy/paste. Nothing leaves the device. */
(function () {
  "use strict";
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
      const r = await fetch(API, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const list = (await r.json()).amiibo.map(({ head, tail, name, character, amiiboSeries, gameSeries, type, image }) => ({ head, tail, name, character, amiiboSeries, gameSeries, type, image }));
      await kvSet("catalog", list);
      catalog = new Map(list.map((a) => [a.head + a.tail, a]));
    } catch (e) {
      if (!catalog) { $("#cat-status").textContent = "Catalog unavailable offline. Your library still works."; return; }
    }
    fillSeries(); renderCatalog(); renderLibrary();
  }
  const info = (model) => catalog?.get(model);

  function fillSeries() {
    const sel = $("#cat-series"); const cur = sel.value;
    const series = [...new Set([...catalog.values()].map((a) => a.amiiboSeries))].sort();
    sel.innerHTML = `<option value="">All series</option>` + series.map((s) => `<option>${esc(s)}</option>`).join("");
    sel.value = cur;
  }

  let owned = new Set();
  function renderCatalog() {
    if (!catalog) return;
    const q = $("#cat-search").value.trim().toLowerCase(), s = $("#cat-series").value;
    const items = [...catalog.values()].filter((a) => (!s || a.amiiboSeries === s) && (!q || `${a.name} ${a.character} ${a.gameSeries}`.toLowerCase().includes(q)));
    $("#cat-status").textContent = `${items.length} amiibo` + (owned.size ? ` · ${owned.size} in your library` : "");
    $("#cat-grid").innerHTML = items.slice(0, 300).map((a) => {
      const m = a.head + a.tail, has = owned.has(m);
      const tag = has ? "button type=\"button\"" : "div";
      const end = has ? "button" : "div";
      return `<${tag} class="tile ${has ? "owned" : "dim"}" ${has ? `data-model="${esc(m)}"` : ""}><div class="art"><img loading="lazy" src="${esc(a.image)}" alt=""></div><div class="name">${esc(a.name)}</div><div class="sub">${esc(a.amiiboSeries)}</div></${end}>`;
    }).join("") + (items.length > 300 ? `<p class="empty">Showing 300 of ${items.length}. Refine the search.</p>` : "");
  }

  /* ---------- Library ---------- */
  let lib = [];
  async function renderLibrary() {
    lib = (await all()).sort((a, b) => a.name.localeCompare(b.name));
    owned = new Set(lib.map((a) => a.model));
    const q = $("#lib-search").value.trim().toLowerCase();
    const items = lib.filter((a) => !q || `${a.name} ${info(a.model)?.amiiboSeries || ""}`.toLowerCase().includes(q));
    $("#lib-empty").hidden = lib.length > 0;
    $("#lib-grid").innerHTML = items.map((a) => {
      const i = info(a.model);
      return `<button type="button" class="tile" data-id="${esc(a.id)}"><div class="art"><img loading="lazy" src="${esc(i?.image || imgUrl(a.model))}" alt="" onerror="this.outerHTML='<div class=ph>?</div>'"></div><div class="name">${esc(a.name)}</div><div class="sub">${esc(i?.amiiboSeries || "Unknown amiibo")}</div></button>`;
    }).join("");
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
    $("#sheet").showModal();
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
  $("#lib-search").addEventListener("input", renderLibrary);
  $("#cat-search").addEventListener("input", renderCatalog);
  $("#cat-series").addEventListener("change", renderCatalog);
  $("#lib-grid").addEventListener("click", (e) => { const t = e.target.closest(".tile"); if (t) openSheet(t.dataset.id); });
  $("#cat-grid").addEventListener("click", (e) => {
    const t = e.target.closest(".tile.owned");
    if (!t) return;
    const match = lib.find((a) => a.model === t.dataset.model);
    if (match) openSheet(match.id);
  });
  $("#sh-send").addEventListener("click", send);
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
  $("#backup-import").addEventListener("change", (e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; });

  const MKT = "https://github.com/MeLlamoCarl/chamiibo";
  function showTab(name) { document.querySelector(`.tabs button[data-tab="${name}"]`).click(); }
  $("#mkt-copy").addEventListener("click", async () => toast((await copy(MKT)) ? "Address copied" : MKT));
  $("#setup-go").addEventListener("click", () => { showTab("settings"); $("#setup").scrollIntoView({ behavior: "smooth" }); });
  $("#setup-hide").addEventListener("click", () => { localStorage.setItem("chamiibo.setupDone", "1"); $("#setup-banner").hidden = true; });
  $("#setup-banner").hidden = localStorage.getItem("chamiibo.setupDone") === "1";

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  renderLibrary(); renderKeys(); renderStorage(); loadCatalog();
  window.__chamiibo = { addDump, all, renderLibrary }; // test hook
})();
