export const VERSION = globalThis.CHAMIIBO_VERSION || "dev";
export const API_URL = "https://www.amiiboapi.org/api/amiibo/";
// Tried in order. GitHub answers 429 (too many requests) to some networks, so the CDN goes first.
export const IMAGE_BASES = [
  "https://cdn.jsdelivr.net/gh/8bitDream/AmiiboAPI@master/",
  "https://raw.githubusercontent.com/8bitDream/AmiiboAPI/master/",
];
export const PLUGIN_REPO = "https://github.com/MeLlamoCarl/chamiibo"; // plugin marketplace address
export const CATALOG_TTL = 24 * 60 * 60 * 1000;
