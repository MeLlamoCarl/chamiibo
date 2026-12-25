/* ZIP reader without dependencies (DecompressionStream). */

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot open ZIP files (iOS 16.4 or newer needed)");
  const out = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")));
  return new Uint8Array(await out.arrayBuffer());
}

/** Lists the .bin files of a ZIP: [{ path, bytes }] or [{ path, error }]. Other files are ignored. */
export async function readZip(input) {
  const z = new Uint8Array(input), v = new DataView(z.buffer, z.byteOffset, z.byteLength);
  let end = -1;
  for (let i = z.length - 22; i >= Math.max(0, z.length - 22 - 0xffff); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("Not a ZIP file, or it is incomplete");
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw new Error("ZIP too large (ZIP64 is not supported)");
  const utf8 = new TextDecoder("utf-8", { fatal: true }), latin = new TextDecoder("latin1");
  const files = [];
  for (let n = 0; n < count; n++) {
    if (p + 46 > z.length || v.getUint32(p, true) !== 0x02014b50) throw new Error("Damaged ZIP file");
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true), raw = z.subarray(p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    let path; // macOS stores UTF-8 names without setting the UTF-8 flag
    try { path = utf8.decode(raw); } catch { path = latin.decode(raw); }
    path = path.normalize("NFC").replace(/\\/g, "/");
    const base = path.split("/").pop();
    if (path.startsWith("__MACOSX/") || base.startsWith("._") || !/\.bin$/i.test(base)) continue;
    try {
      if (flags & 1) throw new Error("Password-protected ZIP entry");
      if (usize > 572) throw new Error(`Not an amiibo dump (${usize} bytes)`);
      if (local + 30 > z.length || v.getUint32(local, true) !== 0x04034b50) throw new Error("Damaged ZIP entry");
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = z.subarray(start, start + csize);
      if (method !== 0 && method !== 8) throw new Error("Unsupported ZIP compression");
      const bytes = method === 0 ? data.slice() : await inflateRaw(data);
      if (bytes.length !== usize) throw new Error("Damaged ZIP entry");
      files.push({ path, bytes });
    } catch (e) { files.push({ path, error: e.message }); }
  }
  return stripRoot(files);
}

/** Compressing "My amiibo/" wraps everything in that folder: drop it when it only holds the real folders. */
export function stripRoot(files) {
  const parts = files.map((f) => f.path.split("/"));
  const root = parts[0]?.length > 1 ? parts[0][0] : null;
  if (!root || !parts.every((x) => x.length > 1 && x[0] === root) || !parts.some((x) => x.length > 2)) return files;
  return files.map((f) => ({ ...f, path: f.path.slice(root.length + 1) }));
}
