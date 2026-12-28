/* Settings tab: shows the card of every feature that has one. */
import { VERSION } from "../config.js";

export default {
  id: "settings",
  tab: { label: "Settings" },
  view: `
    <div class="cards"><i data-slot="settings"></i></div>
    <p class="muted small">Amiibo data and images: <a href="https://github.com/N3evin/AmiiboAPI" target="_blank" rel="noopener">AmiiboAPI</a>. Not affiliated with Nintendo. Use only with amiibo you own.</p>
    <p class="version">Chamiibo Web <span id="app-version">${VERSION.replace("chamiibo-", "")}</span></p>`,
};
