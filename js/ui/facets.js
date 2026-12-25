/* Faceted filters: each select counts the items that pass every OTHER filter and the search.
   Options without matches stay listed but disabled. */
import { $, esc } from "./dom.js";

const order = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
export const compareText = order.compare;

/** facets: [{ sel, all, keys(item) -> [values], fixed?: [[value, label]] }]. Returns the items that pass. */
export function applyFacets(items, facets, matchesSearch) {
  const vals = facets.map((f) => $(f.sel).value);
  const rows = items.map((item) => ({ item, keys: facets.map((f) => f.keys(item).filter(Boolean)) }));
  const found = rows.filter((r) => matchesSearch(r.item));
  const passes = (r, skip) => vals.every((v, i) => i === skip || !v || r.keys[i].includes(v));
  facets.forEach((f, i) => {
    const count = new Map();
    let total = 0;
    for (const r of found) {
      if (!passes(r, i)) continue;
      total++;
      for (const k of r.keys[i]) count.set(k, (count.get(k) || 0) + 1);
    }
    const options = f.fixed || [...new Set(rows.flatMap((r) => r.keys[i]))].sort(order.compare).map((n) => [n, n]);
    const html = `<option value="">${esc(f.all)} (${total})</option>` + options.map(([v, label]) => {
      const n = count.get(v) || 0;
      return `<option value="${esc(v)}"${n || v === vals[i] ? "" : " disabled"}>${esc(label)} (${n})</option>`;
    }).join("");
    const sel = $(f.sel);
    if (sel._html !== html) { sel.innerHTML = sel._html = html; sel.value = vals[i]; } // leave an open picker alone
  });
  return found.filter((r) => passes(r, -1)).map((r) => r.item);
}
