/* Chamiibo core: pure amiibo/NTAG215 helpers (no DOM). Mirrors plugin/src/amiibo.lua
   and amiibo_crypto.lua in the ChamiiboUltra repo. Dumps are Uint8Array(540). */
(function (global) {
  "use strict";
  const SIZE = 540;
  const PREFIX = "CHAMIIBO1";
  const PWD_OFF = 0x214, PACK_OFF = 0x218;

  const hex = (b, sep = "") => Array.from(b, (x) => x.toString(16).padStart(2, "0").toUpperCase()).join(sep);
  const fromHex = (s) => {
    s = s.replace(/[\s:]/g, "");
    if (s.length % 2 || /[^0-9a-f]/i.test(s)) return null;
    return Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
  };

  const uid = (b) => Uint8Array.of(b[0], b[1], b[2], b[4], b[5], b[6], b[7]);
  const pwd = (u) => Uint8Array.of(u[1] ^ u[3] ^ 0xaa, u[2] ^ u[4] ^ 0x55, u[3] ^ u[5] ^ 0xaa, u[4] ^ u[6] ^ 0x55);

  /** 532 B (no PWD/PACK) and 572 B (+signature) dumps become 540 B. */
  function normalize(input) {
    const b = new Uint8Array(input);
    if (b.length === 0) throw new Error("Empty file (a 'Save only UID' export has no pages)");
    if (b.length === 532) { const o = new Uint8Array(SIZE); o.set(b); return o; }
    if (b.length >= SIZE && b.length <= 572) return b.slice(0, SIZE);
    throw new Error(`Unexpected size ${b.length} bytes (need 532, 540 or 572)`);
  }

  function check(b) {
    if (b[0] !== 0x04) throw new Error("UID does not start with 04: not an NXP tag dump");
    if (b[0x10] !== 0xa5) throw new Error("Page 4 does not start with A5: not amiibo data");
  }

  const pwdPackOk = (b) => {
    const p = pwd(uid(b));
    return p.every((x, i) => b[PWD_OFF + i] === x) && b[PACK_OFF] === 0x80 && b[PACK_OFF + 1] === 0x80;
  };

  /** Writes PWD/PACK derived from the UID. Outside the HMAC: never breaks a dump. */
  function fix(b) {
    if (pwdPackOk(b)) return false;
    b.set(pwd(uid(b)), PWD_OFF);
    b[PACK_OFF] = 0x80; b[PACK_OFF + 1] = 0x80;
    return true;
  }

  const modelId = (b) => hex(b.slice(0x54, 0x5c)).toLowerCase();

  function b64(b) { let s = ""; b.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); }
  function unb64(s) { return Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)); }

  /** Text pasted into the Chameleon Ultra GUI plugin. */
  const payload = (name, b) => `${PREFIX}|${String(name || "").replace(/\|/g, "/")}|${b64(b)}`;

  function parsePayload(text) {
    const m = String(text).trim().match(/^(CHAMIIBO\d+)\|([^|]*)\|(.+)$/s);
    if (!m) throw new Error("Not a Chamiibo code");
    if (m[1] !== PREFIX) throw new Error("Code from a newer version");
    const b = normalize(unb64(m[3])); check(b);
    return { name: m[2] || "Amiibo", dump: b };
  }

  /* ---------- Crypto (WebCrypto): verify a dump with the retail keys ---------- */
  const subtle = global.crypto && global.crypto.subtle;
  const cat = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  };

  function parseKeys(k) {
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
  async function unlock(keys, b) {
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

  global.ChamiiboCore = { SIZE, hex, fromHex, uid, pwd, normalize, check, pwdPackOk, fix, modelId, b64, unb64, payload, parsePayload, parseKeys, unlock };
})(typeof window !== "undefined" ? window : globalThis);
