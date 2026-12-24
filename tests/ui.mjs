// node tests/ui.mjs <fixtures dir> [screenshots dir]   End-to-end check in headless Chrome.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { serve, launch, sleep } from "./cdp.mjs";
import "../core.js";
const C = globalThis.ChamiiboCore, fx = path.resolve(process.argv[2]), shots = process.argv[3];
const root = path.resolve(import.meta.dirname, "..");
const srv = await serve(root), b = await launch(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "chui-"));
let fail = 0;
const ok = (name, v) => { console.log(v ? "ok  " : "FAIL", name); if (!v) fail++; };
const text = (s) => b.js(`document.querySelector(${JSON.stringify(s)}).textContent`);
const click = (s) => b.js(`document.querySelector(${JSON.stringify(s)}).click()`);
const shot = async (n) => { if (shots) { await sleep(900); await b.shot(path.join(shots, n + ".png")); } };
const paste = (t) => b.js(`(()=>{const e=document.querySelector('#id-text');e.value=${JSON.stringify(t)};e.dispatchEvent(new Event('input'))})()`);
const load = async () => { await b.cdp("Page.navigate", { url: srv.url }); await b.until(`/\\d+ amiibo/.test(document.querySelector('#lib-status').textContent)`); };
try {
  await load();
  const dd = C.normalize(fs.readFileSync(path.join(fx, "King Dedede_fixed.bin"))), code = process.env.CODE ? fs.readFileSync(process.env.CODE, "utf8") : C.payload("King Dedede", dd);
  await shot("home");
  await click("#identify-btn"); await shot("identify-ask");
  await paste(code.slice(0, 300)); await b.until(`!document.querySelector('#id-error').hidden`);
  ok("cut code explained", /incomplete/.test(await text("#id-error")));
  await paste("hello"); await sleep(200); ok("garbage explained", /Not a Chamiibo code/.test(await text("#id-error")));
  await paste(code); await b.until(`!document.querySelector('#id-result').hidden`);
  ok("identified by name", (await text("#id-name")) === "King Dedede" && /04 F9 1A 2A 75 4C 80/.test(await text("#id-meta")));
  ok("reported as new", /Not in your library/.test(await text("#id-badges"))); await shot("identify-result");
  await click("#id-add"); await b.until(`document.querySelector('#sheet').open`);
  ok("added and opened", (await text("#sh-name")) === "King Dedede"); await click("#sheet .close");
  await click("#identify-btn"); await paste(code); await b.until(`!document.querySelector('#id-result').hidden`);
  ok("second time: in library", /In your library/.test(await text("#id-badges")) && await b.js(`document.querySelector('#id-add').hidden && !document.querySelector('#id-open').hidden`));
  await b.cdp("Page.bringToFront"); await b.cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  await b.cdp("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await click("#id-again"); await b.js(`navigator.clipboard.writeText(${JSON.stringify(code)})`); await click("#id-paste");
  await b.until(`!document.querySelector('#id-result').hidden`, 5000); ok("Paste button", true);
  await click("#id-again"); await b.files("#id-file", [path.join(fx, "Mario_04E3E2A2114A80.bin")]); await b.until(`!document.querySelector('#id-result').hidden`);
  ok(".bin identified", /Mario/.test(await text("#id-name"))); await click("#identify .close");
  await b.files("#keys-file", [path.join(fx, "key_retail.bin")]); await b.until(`/loaded on/.test(document.querySelector('#keys-status').textContent)`);
  const bad = dd.slice(); bad[0xb0] ^= 1;
  await click("#identify-btn"); await paste(C.payload("x", bad)); await b.until(`!document.querySelector('#id-result').hidden`);
  ok("corrupt dump flagged, cannot be added", /HMAC/.test(await text("#id-badges")) && await b.js(`document.querySelector('#id-add').hidden`)); await click("#identify .close");

  fs.mkdirSync(path.join(tmp, "A/Zelda/BOTW"), { recursive: true }); fs.mkdirSync(path.join(tmp, "A/Kirby"));
  fs.copyFileSync(path.join(fx, "04F2F4A2D73880.bin"), path.join(tmp, "A/Zelda/BOTW/Link.bin")); fs.copyFileSync(path.join(fx, "King Dedede.bin"), path.join(tmp, "A/Kirby/D.bin"));
  execFileSync("ditto", ["-c", "-k", "--keepParent", path.join(tmp, "A"), path.join(tmp, "a.zip")]);
  const zip = async () => { await b.files("#import", [path.join(tmp, "a.zip")]); await b.until(`document.querySelector('#report').open`); const t = await b.js(`[...document.querySelectorAll('#rep-counts b')].map(x=>x.textContent).join()`); await b.js(`document.querySelector('#report').close()`); return t; };
  ok("zip: 1 new, 1 already there", (await zip()) === "1,0,1,0"); ok("zip again: no duplicates", (await zip()) === "0,0,2,0");
  ok("folders with parents", (await b.js(`[...document.querySelectorAll('#lib-folder option')].map(o=>o.value).join()`)) === ",Kirby,Zelda,Zelda/BOTW");
  await b.js(`navigator.serviceWorker.ready.then(()=>1)`); await load(); await sleep(1000);
  ok("reload starts on In library", (await b.js(`document.querySelector('#lib-collection').value`)) === "owned");
  srv.close(); await b.cdp("Page.reload"); await sleep(2000);
  ok("works offline", /2 in your library/.test(await text("#lib-status")));
  ok("no JS errors", b.errors.length === 0); if (b.errors.length) console.log(b.errors);
} catch (e) { fail++; console.log("FAIL", e.message, b.errors); }
finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true }); }
process.exit(fail ? 1 : 0);
