/* Retail keys: load, check the library with them, copy them for the plugin. */
import { $, toast, onFiles, plural } from "../ui/dom.js";
import { b64, unb64 } from "../core/bytes.js";
import { parseKeys, unlock } from "../core/crypto.js";
import * as keys from "../data/retail.js";
import * as library from "../data/library.js";
import { copy } from "../services/plugin.js";
import { on } from "../app/bus.js";

async function render() {
  const has = !!(await keys.get());
  $("#keys-status").textContent = has ? "Keys loaded on this device." : "No keys loaded.";
  $("#keys-forget").hidden = $("#keys-copy").hidden = !has;
}

async function loadFile(file) {
  try {
    const raw = new Uint8Array(await file.arrayBuffer()), k = parseKeys(raw), checked = [];
    for (const r of library.all()) {
      let verified = true;
      try { await unlock(k, unb64(r.dump)); } catch { verified = false; }
      checked.push({ ...r, verified });
    }
    const good = checked.filter((r) => r.verified).length, bad = checked.length - good;
    if (checked.length && !good) throw new Error("These keys do not open any amiibo in your library");
    await keys.set(raw);
    await library.save(checked);
    toast(!checked.length ? "Keys saved" : `Keys OK · ${plural(good, "dump")} verified` + (bad ? `, ${bad} damaged` : ""));
  } catch (e) { toast(e.message); }
}

export default {
  id: "keys",
  settings: `
    <div class="card">
      <h2>Amiibo keys</h2>
      <p>Optional. With your own <code>key_retail.bin</code> the app checks every dump is intact. The keys stay on this device and are never uploaded.</p>
      <p class="small">To <b>write blank cards</b>, the plugin needs its own copy: tap <b>Copy keys for the plugin</b>, then in the app run Chamiibo Ultra → <b>Set up amiibo keys</b> and paste. Once per phone.</p>
      <p id="keys-status" class="muted"></p>
      <div class="row">
        <label class="btn">Load key file<input id="keys-file" type="file" hidden></label>
        <button id="keys-copy" class="btn" type="button" hidden>Copy keys for the plugin</button>
        <button id="keys-forget" class="btn danger" type="button" hidden>Forget keys</button>
      </div>
    </div>`,
  init() {
    onFiles("#keys-file", loadFile);
    $("#keys-copy").addEventListener("click", async () => {
      const raw = await keys.raw();
      if (raw) toast((await copy("CHAMIIBOKEYS1|" + b64(raw))) ? "Keys copied: paste them in Chamiibo Ultra → Set up amiibo keys" : "Could not copy");
    });
    $("#keys-forget").addEventListener("click", async () => { await keys.set(null); toast("Keys removed"); });
    on("keys", render);
    render();
  },
};
