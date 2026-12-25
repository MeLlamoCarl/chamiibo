/* Your saved dumps. Kept in memory and written through to IndexedDB: rendering, searching
   and selecting never touch the disk. Record: { id, name, model, dump (base64), path, added, fixed, verified }. */
import * as db from "./db.js";
import { hex, fromHex } from "../core/bytes.js";
import { emit } from "../app/bus.js";

const records = new Map();
let groups = null; // model -> dumps, best first
const others = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("chamiibo-library");
if (others) others.onmessage = () => load();

const best = (x, y) => (y.verified ? 1 : 0) - (x.verified ? 1 : 0) || (y.added || 0) - (x.added || 0);
function changed(tell) {
  groups = null;
  if (tell) others?.postMessage("changed");
  emit("library");
}

export async function load() {
  const saved = await db.readAll();
  records.clear();
  for (const r of saved) records.set(r.id, r);
  changed(false);
}
export const all = () => [...records.values()];
export const get = (id) => records.get(id);
export const size = () => records.size;

export async function save(list) {
  if (!list.length) return;
  await db.writeAll(list);
  for (const r of list) records.set(r.id, r);
  changed(true);
}
export async function remove(ids) {
  if (!ids.length) return;
  await db.deleteAll(ids);
  for (const id of ids) records.delete(id);
  changed(true);
}

/** Dumps grouped by amiibo model; verified ones first, then the newest. */
export function byModel() {
  if (groups) return groups;
  groups = new Map();
  for (const r of records.values()) { const g = groups.get(r.model); g ? g.push(r) : groups.set(r.model, [r]); }
  for (const g of groups.values()) g.sort(best);
  return groups;
}
export const dumpsOf = (model) => byModel().get(model) || [];

export const uidOf = (r) => r.id.slice(0, 14); // variants that share a UID have ids like UID-hash
export const uidText = (r) => hex(fromHex(uidOf(r)), " ");
export const folderOf = (r) => (r.path?.includes("/") ? r.path.slice(0, r.path.lastIndexOf("/")) : "");
