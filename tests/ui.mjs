// node tests/ui.mjs <fixtures dir> [screenshots dir]   End-to-end check in headless Chrome.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { serve, launch, sleep } from "./cdp.mjs";
import * as C from "./core.mjs";
const fx = path.resolve(process.argv[2]), shots = process.argv[3];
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
  ok("suggests adding it", /don't have this amiibo yet/.test(await text("#id-suggest")) && (await text("#id-add")) === "Add to library");
  await click("#id-skip"); ok("Not now adds nothing", (await b.js(`__chamiibo.all().then(a=>a.length)`)) === 0 && !(await b.js(`document.querySelector('#identify').open`)));
  await click("#identify-btn"); await paste(code); await b.until(`!document.querySelector('#id-result').hidden`);
  await click("#id-add"); await b.until(`document.querySelector('#sheet').open`);
  ok("added and opened", (await text("#sh-name")) === "King Dedede"); await click("#sheet .close");
  await click("#identify-btn"); await paste(code); await b.until(`!document.querySelector('#id-result').hidden`);
  ok("no suggestion when saved", await b.js(`document.querySelector('#id-suggest').hidden && document.querySelector('#id-skip').hidden`));
  ok("saved dump == figure", (await b.js(`__chamiibo.all().then(a=>a[0].dump)`)) === C.b64(dd));
  ok("second time: in library", /In your library/.test(await text("#id-badges")) && await b.js(`document.querySelector('#id-add').hidden && !document.querySelector('#id-open').hidden`));
  await b.cdp("Page.bringToFront"); await b.cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  await b.cdp("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await click("#id-again"); await b.js(`navigator.clipboard.writeText(${JSON.stringify(code)})`); await click("#id-paste");
  await b.until(`!document.querySelector('#id-result').hidden`, 5000); ok("Paste button", true);
  await click("#id-again"); await b.files("#id-file", [path.join(fx, "Mario_04E3E2A2114A80.bin")]); await b.until(`!document.querySelector('#id-result').hidden`);
  ok(".bin identified", /Mario/.test(await text("#id-name"))); await click("#identify .close");
  const other = C.normalize(fs.readFileSync(path.join(fx, "King Dedede_fixed_043AD5622F6480.bin")));
  await click("#identify-btn"); await paste(C.payload("x", other)); await b.until(`!document.querySelector('#id-result').hidden`);
  ok("other dump of an owned amiibo", /different dump/.test(await text("#id-suggest")) && (await text("#id-add")) === "Add this dump too"); await click("#identify .close");
  await b.files("#keys-file", [path.join(fx, "key_retail.bin")]); await b.until(`/loaded on/.test(document.querySelector('#keys-status').textContent)`);
  const bad = dd.slice(); bad[0xb0] ^= 1;
  await click("#identify-btn"); await paste(C.payload("x", bad)); await b.until(`!document.querySelector('#id-result').hidden`);
  ok("corrupt dump flagged, cannot be added", /HMAC/.test(await text("#id-badges")) && await b.js(`document.querySelector('#id-add').hidden`)); await click("#identify .close");

  // Batch from the plugin: Dedede is saved, Link and Mario are not.
  const F = ["King Dedede_fixed.bin", "04F2F4A2D73880.bin", "Mario_04E3E2A2114A80.bin"].map((f) => new Uint8Array(fs.readFileSync(path.join(fx, f))));
  const bcode = process.env.BATCH ? fs.readFileSync(process.env.BATCH, "utf8") : C.batchPayload(F.map((dump, i) => ({ name: "n" + i, dump })));
  await click("#identify-btn"); await paste(bcode); await b.until(`!document.querySelector('#id-batch').hidden`);
  ok("batch: suggests only the 2 missing", /don't have 2 of them/.test(await text("#ib-summary")) && (await text("#ib-add")) === "Add 2 to library"); await shot("batch");
  await click("#ib-add"); await b.until(`!document.querySelector('#identify').open`); await sleep(300);
  ok("batch: added", (await b.js(`__chamiibo.all().then(a=>a.length)`)) === 3);
  // Queue: pick in a given order, check the copied text.
  await click("#select-btn"); const ids = ["04F91A2A754C80", "04F2F4A2D73880", "04E3E2A2114A80"];
  for (const id of ids) await click(`[data-id="${id}"]`);
  ok("select: order badges", (await b.js(`${JSON.stringify(ids)}.map(i=>document.querySelector('[data-id="'+i+'"]').dataset.n).join()`)) === "1,2,3"); await shot("select");
  // External links cannot open here: record them instead.
  await b.js(`window.__links=[];document.addEventListener('click',e=>{const a=e.target.closest('a[href^="chameleonultra:"]');if(a){e.preventDefault();__links.push(a.href)}},true)`);
  const link = async () => { const h = await b.js(`__links.pop()||''`); return h && new URL(h).searchParams.get("input"); };
  await click("#select-send"); await b.until(`document.querySelector('#sent').open`); await shot("sent");
  const q = await b.js(`navigator.clipboard.readText()`), qi = C.parseAny(q);
  ok("queue code keeps the order and the bytes", qi.length === 3 && qi.every((x, i) => C.b64(x.dump) === C.b64(F[i])));
  if (process.env.LINK_OUT) fs.writeFileSync(process.env.LINK_OUT, await b.js(`__links.at(-1)`));
  ok("send opens the plugin with the same code", (await link()) === q);
  await click("#sent .open-app"); ok("open again", (await link()) === q);
  if (process.env.QUEUE_OUT) fs.writeFileSync(process.env.QUEUE_OUT, q);
  await b.js(`document.querySelector('#sent').close()`); ok("selection cleared", await b.js(`document.querySelector('#select-bar').hidden && !document.querySelector('.picked')`));

  await click(`[data-id="04F2F4A2D73880"]`); await b.until(`document.querySelector('#sheet').open`); await click("#sh-send"); await b.until(`!document.querySelector('#sh-steps').hidden`);
  const one = C.parseAny(await link()); ok("single send opens the plugin", one.length === 1 && C.b64(one[0].dump) === C.b64(F[1])); await shot("single"); await click("#sheet .close");
  await click("#identify-btn"); await shot("identify-ask"); await click('[data-run="identify-many"]'); ok("read several link", (await link()) === "CHAMIIBORUN1|identify-many");
  await click('[data-run="identify"]'); ok("read one link", (await link()) === "CHAMIIBORUN1|identify"); await click("#identify .close");

  // Select all: only what the filter shows; keeps earlier picks; stops at the limit.
  const search = (q) => b.js(`(async()=>{const e=document.querySelector('#lib-search');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,250))})()`);
  const nums = () => b.js(`[...document.querySelectorAll('.picked')].map(t=>t.dataset.n).join()`);
  await search("link"); await click("#select-btn");
  ok("select all counts the filtered ones", (await text("#select-all")) === "Select all (1)");
  await click("#select-all"); ok("selects only the filtered", (await text("#select-count")) === "1 of 50" && (await text("#select-all")) === "Unselect all");
  await search(""); ok("earlier pick kept", (await text("#select-all")) === "Select all (3)");
  await click("#select-all"); ok("adds the rest", (await text("#select-count")) === "3 of 50" && (await nums()).split(",").sort().join() === "1,2,3");
  await search("zzzz"); ok("nothing to select", await b.js(`document.querySelector('#select-all').disabled`));
  await search(""); await click("#select-all"); ok("unselect all", (await nums()) === "" && await b.js(`document.querySelector('#select-send').disabled`));
  await click("#select-cancel");

  fs.mkdirSync(path.join(tmp, "A/Zelda/BOTW"), { recursive: true }); fs.mkdirSync(path.join(tmp, "A/Kirby"));
  fs.copyFileSync(path.join(fx, "04F2F4A2D73880.bin"), path.join(tmp, "A/Zelda/BOTW/Link.bin")); fs.copyFileSync(path.join(fx, "King Dedede.bin"), path.join(tmp, "A/Kirby/D.bin"));
  execFileSync("ditto", ["-c", "-k", "--keepParent", path.join(tmp, "A"), path.join(tmp, "a.zip")]);
  const zip = async () => { await b.files("#import", [path.join(tmp, "a.zip")]); await b.until(`document.querySelector('#report').open`); const t = await b.js(`[...document.querySelectorAll('#rep-counts b')].map(x=>x.textContent).join()`); await b.js(`document.querySelector('#report').close()`); return t; };
  ok("zip: finds the ones already there", (await zip()) === "0,0,2,0"); ok("zip again: no duplicates", (await zip()) === "0,0,2,0");
  ok("folders with parents", (await b.js(`[...document.querySelectorAll('#lib-folder option')].map(o=>o.value).join()`)) === ",Kirby,Zelda,Zelda/BOTW");
  // Two different things with one model the catalog does not know (like the Happy Home items).
  await click("#keys-forget"); await sleep(200);
  fs.mkdirSync(path.join(tmp, "B/Special items"), { recursive: true });
  [F[0], F[1]].forEach((d, i) => { const x = d.slice(); x.set([0xee, 0xee, 0, 1, 0, 0, 5, 2], 0x54); fs.writeFileSync(path.join(tmp, `B/Special items/thing ${i}.bin`), x); });
  execFileSync("ditto", ["-c", "-k", "--keepParent", path.join(tmp, "B"), path.join(tmp, "b.zip")]);
  await b.files("#import", [path.join(tmp, "b.zip")]); await b.until(`document.querySelector('#report').open`); await b.js(`document.querySelector('#report').close()`);
  ok("unknown amiibo: named after the folder, last in the list", /^Special items ×2/.test(await b.js(`[...document.querySelectorAll('.tile')].at(-1).querySelector('.name').textContent`)));
  ok("unknown amiibo are not duplicates", await b.js(`document.querySelector('#dedupe').disabled`));

  await b.js(`navigator.serviceWorker.ready.then(()=>1)`); await load(); await sleep(1000);
  await b.until(`document.querySelectorAll('.art[data-state="ready"]').length >= 3`, 20000);
  ok("pictures are saved on the device", (await b.js(`caches.open('chamiibo-img').then(c=>c.keys()).then(k=>k.length)`)) >= 3);
  await b.js(`window.__tile=document.querySelector('.tile img');window.__added=0;new MutationObserver(l=>{for(const m of l)__added+=m.addedNodes.length}).observe(document.querySelector('#lib-grid'),{childList:true})`);
  // First source refuses (429 or down): the second one must take over.
  await b.cdp("Network.setBypassServiceWorker", { bypass: true }); await b.cdp("Network.setCacheDisabled", { cacheDisabled: true });
  await b.cdp("Network.setBlockedURLs", { urls: ["*cdn.jsdelivr.net*"] }); await load();
  await b.until(`document.querySelectorAll('.art[data-state="ready"]').length >= 3`, 20000);
  ok("second picture source takes over", /raw\.githubusercontent/.test(await b.js(`document.querySelector('.tile img').currentSrc`)));
  await b.cdp("Network.setBlockedURLs", { urls: [] }); await b.cdp("Network.setBypassServiceWorker", { bypass: false }); await b.cdp("Network.setCacheDisabled", { cacheDisabled: false }); await load(); await sleep(1500);
  await b.js(`window.__tile=document.querySelector('.tile img');window.__added=0;new MutationObserver(l=>{for(const m of l)__added+=m.addedNodes.length}).observe(document.querySelector('#lib-grid'),{childList:true})`);
  await click("[data-tab=settings]"); await sleep(200); await click("[data-tab=library]"); await sleep(200);
  ok("changing tab keeps the pictures", await b.js(`__added === 0 && __tile.isConnected && __tile.naturalWidth > 0`));
  await b.js(`(()=>{const e=document.querySelector('#lib-search');e.focus();e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`);
  ok("Enter closes the keyboard", await b.js(`document.activeElement.id !== 'lib-search'`));
  await click("#select-btn"); ok("select all works right after opening", (await text("#select-all")) === "Select all (4)"); await click("#select-cancel");
  ok("reload starts on In library", (await b.js(`document.querySelector('#lib-collection').value`)) === "owned");
  srv.close(); await b.cdp("Page.reload"); await sleep(2000);
  ok("each version has its own module addresses", await b.js(`performance.getEntriesByType('resource').filter(e=>/\\/(js|css)\\//.test(e.name)).every(e=>e.name.includes('/'+CHAMIIBO_VERSION+'/'))`));
  ok("works offline", /4 in your library/.test(await text("#lib-status")));
  ok("pictures work offline", (await b.js(`document.querySelectorAll('.art[data-state="ready"]').length`)) >= 3);
  ok("no JS errors", b.errors.length === 0); if (b.errors.length) console.log(b.errors);
} catch (e) { fail++; console.log("FAIL", e.message, b.errors); }
finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true }); }
process.exit(fail ? 1 : 0);
