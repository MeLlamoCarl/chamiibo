// node tests/core.test.js <fixtures dir>   (fixtures are personal dumps, not in git)
const fs = require("fs"), path = require("path"), cp = require("child_process");
require("../core.js");
const C = globalThis.ChamiiboCore;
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
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
