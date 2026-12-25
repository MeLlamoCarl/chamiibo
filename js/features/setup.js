/* How to install the plugin: first-time banner and the guide in Settings. */
import { $, toast } from "../ui/dom.js";
import { PLUGIN_REPO } from "../config.js";
import { copy } from "../services/plugin.js";
import { showTab } from "../app/shell.js";

const DONE = "chamiibo.setupDone";

export default {
  id: "setup",
  banner: `
    <div id="setup-banner" class="banner" hidden>
      <span>First time? Add the plugin to the Chameleon Ultra app.</span>
      <button id="setup-go" class="btn primary" type="button">Show me</button>
      <button id="setup-hide" class="close" type="button" aria-label="Dismiss">×</button>
    </div>`,
  settings: `
    <div class="card" id="setup">
      <h2>Set up the Chameleon Ultra app</h2>
      <p>Amiibo reach your Chameleon through the free <b>Chamiibo Ultra</b> plugin, which runs inside the <a href="https://github.com/GameTec-live/ChameleonUltraGUI#installation" target="_blank" rel="noopener">Chameleon Ultra GUI</a> app (iPhone, Android, Mac). One time only:</p>
      <ol class="guide">
        <li>Install <b>Chameleon Ultra GUI</b> and connect your Chameleon (Bluetooth or USB).</li>
        <li>Copy the plugin address:
          <div class="row"><code id="mkt-url">${PLUGIN_REPO}</code><button id="mkt-copy" class="btn" type="button">Copy</button></div>
        </li>
        <li>In the app open <b>Plugins</b> (puzzle icon) and tap the <b>storefront</b> icon at the top to open the <b>Marketplace</b>.</li>
        <li>Tap the <b>gear</b> (repositories), paste the address and add it.</li>
        <li>Find <b>Chamiibo Ultra</b> in the list and tap <b>Install</b>. New versions appear there as <b>Update</b>.</li>
        <li>To write blank cards the plugin also needs your keys: see <b>Amiibo keys</b>.</li>
      </ol>
      <p class="muted small">Then open an amiibo here and tap <b>Send to Chameleon</b>.</p>
      <p class="small">No marketplace? <a href="plugin/chamiibo-ultra.plugin.json" download>Download the plugin file</a> and import it with the upload icon in Plugins.</p>
    </div>`,
  init() {
    $("#mkt-copy").addEventListener("click", async () => toast((await copy(PLUGIN_REPO)) ? "Address copied" : PLUGIN_REPO));
    $("#setup-go").addEventListener("click", () => { showTab("settings"); $("#setup").scrollIntoView({ behavior: "smooth", block: "center" }); });
    $("#setup-hide").addEventListener("click", () => { localStorage.setItem(DONE, "1"); $("#setup-banner").hidden = true; });
    $("#setup-banner").hidden = localStorage.getItem(DONE) === "1";
  },
};
