/* NTAG215 amiibo dumps (Uint8Array of 540). Mirrors plugin/src/amiibo.lua in ChamiiboUltra. */
import { hex } from "./bytes.js";

export const SIZE = 540;
const PWD_OFF = 0x214, PACK_OFF = 0x218;

export const uid = (b) => Uint8Array.of(b[0], b[1], b[2], b[4], b[5], b[6], b[7]);
export const pwd = (u) => Uint8Array.of(u[1] ^ u[3] ^ 0xaa, u[2] ^ u[4] ^ 0x55, u[3] ^ u[5] ^ 0xaa, u[4] ^ u[6] ^ 0x55);

/** 532 B (no PWD/PACK) and 572 B (+signature) dumps become 540 B. */
export function normalize(input) {
  const b = new Uint8Array(input);
  if (b.length === 0) throw new Error("Empty file (a 'Save only UID' export has no pages)");
  if (b.length === 532) { const o = new Uint8Array(SIZE); o.set(b); return o; }
  if (b.length >= SIZE && b.length <= 572) return b.slice(0, SIZE);
  throw new Error(`Unexpected size ${b.length} bytes (need 532, 540 or 572)`);
}

export function check(b) {
  if (b[0] !== 0x04) throw new Error("UID does not start with 04: not an NXP tag dump");
  if (b[0x10] !== 0xa5) throw new Error("Page 4 does not start with A5: not amiibo data");
}

export const pwdPackOk = (b) => {
  const p = pwd(uid(b));
  return p.every((x, i) => b[PWD_OFF + i] === x) && b[PACK_OFF] === 0x80 && b[PACK_OFF + 1] === 0x80;
};

/** Writes PWD/PACK derived from the UID. Outside the HMAC: never breaks a dump. */
export function fix(b) {
  if (pwdPackOk(b)) return false;
  b.set(pwd(uid(b)), PWD_OFF);
  b[PACK_OFF] = 0x80; b[PACK_OFF + 1] = 0x80;
  return true;
}

export const modelId = (b) => hex(b.slice(0x54, 0x5c)).toLowerCase();

/** Same tag content, ignoring PWD/PACK (they are derived from the UID and may be missing). */
export const sameData = (a, b) => { for (let i = 0; i < PWD_OFF; i++) if (a[i] !== b[i]) return false; return true; };

/** FNV-1a over the tag data: a short, stable suffix for variants that share a UID. */
function shortHash(b) {
  let h = 0x811c9dc5;
  for (let i = 0; i < PWD_OFF; i++) h = Math.imul(h ^ b[i], 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** Decides what to do with an incoming dump, given the saved ones that share its UID.
    Never drops data: different content from another file becomes a separate variant. */
export function planImport(saved, dump, path) {
  const model = modelId(dump);
  const same = saved.filter((s) => s.model === model);
  const equal = same.find((s) => sameData(s.bytes, dump));
  if (equal) return { action: "same", id: equal.id };
  const moved = path && same.find((s) => s.path === path);
  if (moved) return { action: "update", id: moved.id };
  const u = hex(uid(dump));
  return { action: "add", id: saved.some((s) => s.id === u) ? `${u}-${shortHash(dump)}` : u };
}
