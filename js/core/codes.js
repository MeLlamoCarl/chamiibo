/* Text codes exchanged with the Chamiibo Ultra plugin. Any change must match plugin/src/amiibo.lua. */
import { b64, unb64 } from "./bytes.js";
import { SIZE, normalize, check } from "./dump.js";

const PREFIX = "CHAMIIBO1";

/** Text pasted into the Chameleon Ultra GUI plugin. */
export const payload = (name, b) => `${PREFIX}|${String(name || "").replace(/\|/g, "/")}|${b64(b)}`;

/** Several amiibo in one text: CHAMIIBO2|count|name|base64|name|base64... Same format in plugin/src/amiibo.lua. */
export const BATCH_MAX = 50;
export const batchPayload = (items) => ["CHAMIIBO2", items.length, ...items.flatMap((i) => [String(i.name || "").replace(/\|/g, "/").trim() || "Amiibo", b64(i.dump)])].join("|");

/** Single code or batch -> [{ name, dump }]. */
export function parseAny(text) {
  text = String(text).trim();
  if (!text.startsWith("CHAMIIBO2|")) return [parsePayload(text)];
  const parts = text.split("|"), count = Number(parts[1]);
  if (!Number.isInteger(count) || count < 1) throw new Error("Damaged code");
  if (count > BATCH_MAX) throw new Error(`A batch can hold up to ${BATCH_MAX} amiibo`);
  if (parts.length !== 2 + count * 2) throw new Error("The code is incomplete: copy all of it");
  return Array.from({ length: count }, (_, i) => {
    let dump;
    try { dump = unb64(parts[3 + i * 2]); } catch { dump = []; }
    if (dump.length !== SIZE) throw new Error("The code is incomplete: copy all of it");
    check(dump);
    return { name: parts[2 + i * 2], dump };
  });
}

/** Link that runs the Chamiibo Ultra plugin with this text. Null when the app would reject the length. */
export function pluginLink(text, repo) {
  if (new TextEncoder().encode(text).length > 64 * 1024) return null;
  const q = { id: "chamiibo-ultra", repo, input: text };
  return "chameleonultra://plugin/run?" + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
}

export function parsePayload(text) {
  const m = String(text).trim().match(/^(CHAMIIBO\d+)\|([^|]*)\|(.+)$/s);
  if (!m) throw new Error("Not a Chamiibo code");
  if (m[1] !== PREFIX) throw new Error("Code from a newer version");
  const b = normalize(unb64(m[3])); check(b);
  return { name: m[2] || "Amiibo", dump: b };
}
