/* Amiibo names, series and dates from AmiiboAPI. The copy on the device is used at once;
   the network is asked at most once a day, and the page only re-renders if the data changed. */
import { kvGet, kvSet } from "./db.js";
import { emit } from "../app/bus.js";
import { API_URL, CATALOG_TTL } from "../config.js";

let map = null; // model -> info
export const loaded = () => !!map;
export const info = (model) => map?.get(model);
export const entries = () => map || new Map();
/** True only when we know the catalog lacks this model. */
export const isUnknown = (model) => !!map && !map.has(model);

const index = (list) => new Map(list.map((a) => [a.head + a.tail, a]));

export async function loadSaved() {
  const saved = await kvGet("catalog");
  if (saved?.length) map = index(saved);
}

export async function refresh() {
  if (map && Date.now() - ((await kvGet("catalogAt")) || 0) < CATALOG_TTL) return;
  const r = await fetch(API_URL);
  if (!r.ok) throw new Error(`AmiiboAPI answered ${r.status}`);
  const list = (await r.json()).amiibo.map(({ head, tail, name, character, amiiboSeries, gameSeries, type, release }) =>
    ({ head, tail, name, character, amiiboSeries, gameSeries, type, release }));
  if (!list.length) throw new Error("AmiiboAPI sent an empty list");
  const same = map && JSON.stringify([...map.values()]) === JSON.stringify(list);
  if (!same) { map = index(list); await kvSet("catalog", list); }
  await kvSet("catalogAt", Date.now());
  if (!same) emit("catalog");
}
