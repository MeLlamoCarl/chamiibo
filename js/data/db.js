/* IndexedDB: store "amiibo" (records by id) and "kv" (catalog, keys). */
let opening;
function open() {
  return (opening ||= new Promise((res, rej) => {
    const r = indexedDB.open("chamiibo", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("amiibo", { keyPath: "id" }); r.result.createObjectStore("kv"); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { opening = null; rej(r.error); };
  }));
}

/** Runs fn(store) in one transaction. Resolves with the result of the request fn returns, once committed. */
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), request = fn(t.objectStore(store));
    t.oncomplete = () => res(request?.result);
    t.onerror = t.onabort = () => rej(t.error || new Error("Could not save (is the device storage full?)"));
  });
}

export const readAll = () => tx("amiibo", "readonly", (s) => s.getAll());
export const writeAll = (records) => tx("amiibo", "readwrite", (s) => { for (const r of records) s.put(r); });
export const deleteAll = (ids) => tx("amiibo", "readwrite", (s) => { for (const id of ids) s.delete(id); });
export const kvGet = (k) => tx("kv", "readonly", (s) => s.get(k));
export const kvSet = (k, v) => tx("kv", "readwrite", (s) => { v === undefined ? s.delete(k) : s.put(v, k); });
