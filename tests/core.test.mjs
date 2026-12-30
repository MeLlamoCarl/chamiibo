// node tests/core.test.mjs <fixtures dir>   (fixtures are personal dumps, not in git)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import cp from "node:child_process";
import * as C from "./core.mjs";
const __dirname = import.meta.dirname, root = path.join(__dirname, "..");
const dir = process.argv[2];
const rd = (f) => new Uint8Array(fs.readFileSync(path.join(dir, f)));
let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log("ok  ", name); } catch (e) { fail++; console.log("FAIL", name, e.message); }
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

(async () => {
  await t("pwd Link FA763002", () => { if (C.hex(C.pwd(C.fromHex("04F2F4A2D73880"))) !== "FA763002") throw Error(); });
  await t("fix == python (King Dedede)", () => {
    const b = C.normalize(rd("King Dedede.bin")); if (!C.fix(b)) throw Error("no fix");
    if (!same(b, rd("King Dedede_fixed.bin"))) throw Error("bytes differ");
  });
  await t("model id Mario gold", () => { if (C.modelId(rd("Mario_04E3E2A2114A80.bin")) !== "00000000003c0102") throw Error(); });
  await t("normalize errors", () => { try { C.normalize(new Uint8Array(0)); throw Error("no throw"); } catch (e) { if (!/Empty/.test(e.message)) throw e; } });
  const keys = C.parseKeys(rd("key_retail.bin"));
  await t("unlock verifies HMAC (Link, Dedede, Mario)", async () => {
    for (const f of ["04F2F4A2D73880.bin", "King Dedede.bin", "Mario_04E3E2A2114A80.bin"]) await C.unlock(keys, rd(f));
  });
  await t("corrupt dump rejected", async () => {
    const b = rd("King Dedede_fixed.bin"); b[200] ^= 1;
    try { await C.unlock(keys, b); throw Error("accepted"); } catch (e) { if (!/HMAC/.test(e.message)) throw e; }
  });
  await t("payload round trip + accepted by plugin Lua parser", () => {
    const b = C.normalize(rd("King Dedede.bin")); C.fix(b);
    const p = C.payload("King Dedede", b);
    const back = C.parsePayload(p); if (!same(back.dump, b) || back.name !== "King Dedede") throw Error("js round trip");
    const plugin = path.resolve(__dirname, "../../ChamiiboUltra/plugin/src/amiibo.lua");
    const lua = `local a=dofile(${JSON.stringify(plugin)}) local r=assert(a.parse_payload(io.read("a"))) io.write(r.name,"|",a.hex(r.dump))`;
    const out = cp.execFileSync("lua", ["-e", lua], { input: p }).toString();
    if (out !== "King Dedede|" + C.hex(b)) throw Error("lua disagrees");
  });
  await t("batch: JS and Lua agree, cut text rejected", () => {
    const items = [["Dedede | x", "King Dedede_fixed.bin"], ["Pokémon", "04F2F4A2D73880.bin"]].map(([name, f]) => ({ name, dump: rd(f) }));
    const code = C.batchPayload(items), back = C.parseAny(code);
    if (back.length !== 2 || back[0].name !== "Dedede / x" || !same(back[1].dump, items[1].dump)) throw Error("round trip");
    const plugin = path.resolve(__dirname, "../../ChamiiboUltra/plugin/src/amiibo.lua");
    const out = cp.execFileSync("lua", ["-e", `local a=dofile(${JSON.stringify(plugin)}) io.write(a.make_batch(assert(a.parse_any(io.read("a")))))`], { input: code }).toString();
    if (out !== code) throw Error("lua disagrees");
    for (const n of [12, 500, 1000, code.length - 4]) { let ok = false; try { C.parseAny(code.slice(0, n)); ok = true; } catch {} if (ok) throw Error("cut at " + n); }
    if (C.parseAny(C.payload("a", items[0].dump)).length !== 1) throw Error("single");
  });
  await t("plugin link: exact text back, size limit", () => {
    const repo = "https://github.com/MeLlamoCarl/chamiibo-web", dump = rd("King Dedede_fixed.bin");
    const code = C.batchPayload(Array.from({ length: 50 }, (_, i) => ({ name: `Pokémon & Co + ${i}`, dump })));
    const u = new URL(C.pluginLink(code, repo));
    if (u.host !== "plugin" || u.pathname !== "/run" || u.searchParams.get("input") !== code || u.searchParams.get("repo") !== repo) throw Error(u.href.slice(0, 200));
    if (C.pluginLink("é".repeat(32769), repo) !== null) throw Error("limit");
  });
  await t("offline copy lists every file of the app, and all of them exist", () => {
    const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8"), html = fs.readFileSync(path.join(root, "index.html"), "utf8");
    const listed = [...sw.matchAll(/^  "(.+?)",$/gm)].map((m) => m[1]).filter((f) => f !== "./");
    const real = ["js", "css", "icons"].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.(js|css|png)$/.test(f));
    const missing = real.filter((f) => !listed.includes(f)), gone = listed.filter((f) => !fs.existsSync(path.join(root, f)));
    if (missing.length || gone.length) throw Error(`add to sw.js: ${missing} | remove: ${gone}`);
    // .gitignore protects keys and dumps: a module it matches would never be published.
    const ignored = cp.spawnSync("git", ["check-ignore", "--no-index", ...listed], { cwd: root, encoding: "utf8" }).stdout.trim();
    if (ignored) throw Error(`ignored by git, rename: ${ignored}`);
    const modules = real.filter((f) => f.startsWith("js/") && !html.includes(`"${f}"`));
    if (modules.length) throw Error(`add modulepreload to index.html: ${modules}`);
    if (!/^self\.CHAMIIBO_VERSION = "chamiibo-v\d+";$/m.test(fs.readFileSync(path.join(root, "js/version.js"), "utf8"))) throw Error("version");
  });
  await t("zip: folders, accents, root folder, junk entries", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "chz-"));
    const put = (p, b) => { const f = path.join(tmp, "Mis amiibo", p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); };
    put("Pokémon/Kirby/King Dedede.bin", rd("King Dedede.bin")); put("Zelda/Link.bin", rd("04F2F4A2D73880.bin"));
    put("suelto.bin", rd("Mario_04E3E2A2114A80.bin")); put("Zelda/foto.png", "x"); put("Zelda/._Link.bin", "x"); put("big.bin", Buffer.alloc(2048));
    for (const flag of ["-9", "-0"]) { // deflated and stored
      const out = path.join(tmp, `t${flag}.zip`);
      cp.execFileSync("zip", ["-rq", flag, out, "Mis amiibo"], { cwd: tmp });
      const got = await C.readZip(fs.readFileSync(out)), by = Object.fromEntries(got.map((f) => [f.path, f]));
      if (Object.keys(by).sort().join("|") !== "Pokémon/Kirby/King Dedede.bin|Zelda/Link.bin|big.bin|suelto.bin") throw Error(Object.keys(by).join("|"));
      if (!same(by["Pokémon/Kirby/King Dedede.bin"].bytes, rd("King Dedede.bin"))) throw Error("bytes differ");
      if (!/2048/.test(by["big.bin"].error)) throw Error("big file accepted");
    }
    const z = fs.readFileSync(path.join(tmp, "t-9.zip"));
    for (const bad of [z.subarray(0, 300), Buffer.from("hello")]) { try { await C.readZip(bad); throw Error("accepted"); } catch (e) { if (!/ZIP/.test(e.message)) throw e; } }
    fs.rmSync(tmp, { recursive: true });
  });
  await t("import plan: same, updated, variant, UID clash", () => {
    const a = C.normalize(rd("King Dedede_fixed.bin")), u = C.hex(C.uid(a)), b = a.slice(); b[0xb0] ^= 1;
    const saved = [{ id: u, model: C.modelId(a), bytes: a, path: "K/a.bin" }];
    const is = (r, action, re) => { if (r.action !== action || !re.test(r.id)) throw Error(JSON.stringify(r)); };
    is(C.planImport([], a, "K/a.bin"), "add", /^\w{14}$/);
    is(C.planImport(saved, C.normalize(rd("King Dedede.bin")), "other.bin"), "same", /^\w{14}$/); // only PWD/PACK differ
    is(C.planImport(saved, b, "K/a.bin"), "update", /^\w{14}$/);
    is(C.planImport(saved, b, "K/b.bin"), "add", /^\w{14}-\w{8}$/);
    const other = a.slice(); other[0x54] ^= 1;
    is(C.planImport(saved, other, "K/a.bin"), "add", /-\w{8}$/);
  });
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
