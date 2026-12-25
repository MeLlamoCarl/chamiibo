/* Byte helpers. No DOM, no storage: everything in js/core runs in Node too. */
export const hex = (b, sep = "") => Array.from(b, (x) => x.toString(16).padStart(2, "0").toUpperCase()).join(sep);
export const fromHex = (s) => {
  s = s.replace(/[\s:]/g, "");
  if (s.length % 2 || /[^0-9a-f]/i.test(s)) return null;
  return Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
};

export function b64(b) { let s = ""; b.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); }
export function unb64(s) { return Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)); }

export const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
};
