/* Your own retail keys. They never leave the device. */
import { kvGet, kvSet } from "./db.js";
import { parseKeys } from "../core/crypto.js";
import { emit } from "../app/bus.js";

export async function raw() { const k = await kvGet("keys"); return k ? new Uint8Array(k) : null; }
export async function get() { try { const k = await raw(); return k ? parseKeys(k) : null; } catch { return null; } }
export async function set(bytes) { await kvSet("keys", bytes || undefined); emit("keys"); }
