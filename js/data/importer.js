/* Adds dumps to the library. Importing the same files again changes nothing. */
import { hex, b64, unb64 } from "../core/bytes.js";
import { normalize, check, fix, uid, modelId, planImport } from "../core/dump.js";
import { unlock } from "../core/crypto.js";
import * as library from "./library.js";
import * as keys from "./retail.js";
import { info } from "./catalog.js";

/** files: [{ path, bytes }] or [{ path, error }]. Everything is saved in one transaction. */
export async function importDumps(files, onProgress) {
  const res = { added: 0, updated: 0, same: 0, errors: [] };
  const k = await keys.get(), byUid = new Map(), changed = new Map(), seen = new Set();
  for (const a of library.all()) {
    const u = library.uidOf(a), g = byUid.get(u);
    g ? g.push(a) : byUid.set(u, [a]);
  }
  const working = new Map(); // decode only the saved dumps that share a UID with the import
  const groupFor = (u) => {
    if (!working.has(u)) working.set(u, (byUid.get(u) || []).map((a) => ({ ...a, bytes: unb64(a.dump) })));
    return working.get(u);
  };
  let n = 0;
  for (const f of files) {
    if (++n % 50 === 0) { onProgress?.(n, files.length); await new Promise((r) => setTimeout(r)); }
    try {
      if (f.error) throw new Error(f.error);
      const b = normalize(f.bytes); check(b);
      const fixed = fix(b);
      if (k) await unlock(k, b); // throws on bad HMAC
      const group = groupFor(hex(uid(b))), plan = planImport(group, b, f.path);
      let rec = group.find((r) => r.id === plan.id);
      if (plan.action === "same") {
        res.same++;
        // The file moved to another folder in the ZIP: follow it (first copy wins within one import).
        const follow = f.path.includes("/") && rec.path !== f.path && !seen.has(rec.id);
        seen.add(rec.id);
        if (!follow && (rec.verified || !k)) continue;
        if (follow) rec.path = f.path;
        if (k) rec.verified = true;
      } else {
        const model = modelId(b);
        const data = { model, dump: b64(b), bytes: b, fixed, verified: k ? true : null, path: f.path };
        if (rec) { Object.assign(rec, data); res.updated++; }
        else {
          const base = f.path.split("/").pop().replace(/\.bin$/i, "");
          rec = { id: plan.id, name: info(model)?.name || base, added: Date.now(), ...data };
          group.push(rec); res.added++;
        }
        seen.add(rec.id);
      }
      changed.set(rec.id, rec);
    } catch (e) { res.errors.push({ path: f.path, message: e.message }); }
  }
  await library.save([...changed.values()].map(({ bytes, ...a }) => a));
  return res;
}
