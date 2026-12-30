export const VERSION = globalThis.CHAMIIBO_VERSION || "dev";
export const API_URL = "https://www.amiiboapi.org/api/amiibo/";
// Amiibo pictures, tried in order (WebP is about 17 KB, PNG 140 KB). GitHub goes last: it answers 429
// (too many requests) to some networks. jsDelivr refuses a few WebP files (repository over its size limit).
const CDN = "https://cdn.jsdelivr.net/gh/8bitDream/AmiiboAPI@master/", GITHUB = "https://raw.githubusercontent.com/8bitDream/AmiiboAPI/master/";
export const pictureUrls = (icon) => [`${CDN}webp/${icon}.webp`, `${CDN}images/${icon}.png`, `${GITHUB}webp/${icon}.webp`];
export const PLUGIN_REPO = "https://github.com/MeLlamoCarl/chamiibo-web"; // plugin marketplace address
export const CATALOG_TTL = 24 * 60 * 60 * 1000;
