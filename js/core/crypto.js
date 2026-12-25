/* Checks a dump with the retail keys (WebCrypto). */
import { cat } from "./bytes.js";

const subtle = globalThis.crypto?.subtle;

export function parseKeys(k) {
  k = new Uint8Array(k);
  if (k.length !== 160) throw new Error(`Key file must be 160 bytes, got ${k.length}`);
  const one = (o) => ({
    hmacKey: k.slice(o, o + 16), type: k.slice(o + 16, o + 30), magicSize: k[o + 31],
    magic: k.slice(o + 32, o + 48), xorPad: k.slice(o + 48, o + 80),
  });
  const keys = { data: one(0), tag: one(80) };
  if (keys.data.magicSize > 16 || keys.tag.magicSize > 16) throw new Error("Not an amiibo retail key file");
  return keys;
}

async function hmac(key, msg) {
  const k = await subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle.sign("HMAC", k, msg));
}

async function derive(key, d) {
  const extract = cat(d.slice(0x11, 0x13), new Uint8Array(14));
  const user = d.slice(0x60, 0x80).map((x, i) => x ^ key.xorPad[i]);
  const seed = cat(key.type, extract.slice(0, 16 - key.magicSize), key.magic.slice(0, key.magicSize),
    d.slice(0, 8), d.slice(0, 8), user);
  const h1 = await hmac(key.hmacKey, cat(Uint8Array.of(0, 1), seed));
  const h0 = await hmac(key.hmacKey, cat(Uint8Array.of(0, 0), seed));
  return { hmacKey: h1.slice(0, 16), aesKey: h0.slice(0, 16), iv: h0.slice(16, 32) };
}

/** Decrypts and checks both HMACs. Returns the plain dump or throws. */
export async function unlock(keys, b) {
  if (!subtle) throw new Error("WebCrypto unavailable (open the site over https)");
  const d = new Uint8Array(b);
  const t = await derive(keys.tag, d), k = await derive(keys.data, d);
  const aes = await subtle.importKey("raw", k.aesKey, "AES-CTR", false, ["decrypt"]);
  const block = cat(d.slice(0x14, 0x34), d.slice(0xa0, 0x208));
  const plain = new Uint8Array(await subtle.decrypt({ name: "AES-CTR", counter: k.iv, length: 128 }, aes, block));
  d.set(plain.slice(0, 32), 0x14); d.set(plain.slice(32), 0xa0);
  const tagH = await hmac(t.hmacKey, cat(d.slice(0, 8), d.slice(0x54, 0x80)));
  const dataH = await hmac(k.hmacKey, cat(d.slice(0x11, 0x34), d.slice(0xa0, 0x208), tagH, d.slice(0, 8), d.slice(0x54, 0x80)));
  const eq = (a, o) => a.every((x, i) => d[o + i] === x);
  if (!eq(tagH, 0x34)) throw new Error("Tag HMAC mismatch (wrong keys or corrupt dump)");
  if (!eq(dataH, 0x80)) throw new Error("Data HMAC mismatch (corrupt dump)");
  return d;
}
