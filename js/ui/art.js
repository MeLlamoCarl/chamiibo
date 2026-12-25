/* Amiibo pictures. One place decides the source, the retries and the placeholder.
   crossOrigin matters: without it the service worker gets an opaque answer it cannot check or store. */
import { IMAGE_BASE } from "../config.js";
import { isUnknown } from "../data/catalog.js";

const file = (m) => `icon_${m.slice(0, 8)}-${m.slice(8)}`;
const sources = (m) => [`${IMAGE_BASE}webp/${file(m)}.webp`, `${IMAGE_BASE}images/${file(m)}.png`]; // about 17 KB, 140 KB
const RETRY_MS = [2000, 10000];
const waiting = new Set(); // pictures that failed: tried again when the connection returns

/** Fills a .art box with the picture of a model. Does nothing if it already shows it. */
export function setArt(box, model, { lazy = true } = {}) {
  if (isUnknown(model)) { box.dataset.model = model; box.dataset.state = "none"; box.replaceChildren(); return; }
  if (box.dataset.model === model && box.dataset.state !== "none") return;
  box.dataset.model = model; box.dataset.state = "loading";
  const img = new Image(), urls = sources(model);
  let source = 0, round = 0;
  const start = () => { source = 0; img.src = urls[0]; };
  img.alt = ""; img.crossOrigin = "anonymous"; img.decoding = "async"; img.draggable = false;
  if (lazy) img.loading = "lazy";
  img.onload = () => { box.dataset.state = "ready"; waiting.delete(retry); };
  img.onerror = () => {
    if (++source < urls.length) { img.src = urls[source]; return; }
    box.dataset.state = "failed";
    if (round < RETRY_MS.length) setTimeout(retry, RETRY_MS[round++]);
    else waiting.add(retry);
  };
  function retry() {
    waiting.delete(retry);
    if (box.firstChild === img && box.dataset.state === "failed") start();
  }
  box.replaceChildren(img);
  start();
}
addEventListener("online", () => { for (const retry of [...waiting]) retry(); });
