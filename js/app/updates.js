/* Service worker: offline use and updates. The app runs from its own copy, so it starts at once;
   a new version waits until you accept it or until the app is idle in the background. */
import { VERSION } from "../config.js";
import { $ } from "../ui/dom.js";

const ask = (worker) => new Promise((res) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = (e) => res(e.data);
  worker.postMessage("version", [port2]);
  setTimeout(res, 3000);
});
const busy = () => $("dialog[open]") || document.body.classList.contains("selecting");

export async function start() {
  if (!("serviceWorker" in navigator)) return;
  let accepted = false, waiting = null;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (accepted) location.reload(); });
  const apply = () => { accepted = true; waiting.postMessage("activate"); };
  $("#update-now").addEventListener("click", apply);

  const ready = async (worker) => {
    if (!navigator.serviceWorker.controller) return; // first install
    if ((await ask(worker)) === VERSION) { worker.postMessage("activate"); return; } // this page is already the new one
    waiting = worker;
    $("#update").hidden = false;
  };
  try {
    const reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
    if (reg.waiting) ready(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker.addEventListener("statechange", () => { if (worker.state === "installed") ready(worker); });
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { if (waiting && !busy()) apply(); }
      else reg.update().catch(() => {}); // an app left open for days still finds new versions
    });
  } catch { /* the app works without it, only not offline */ }
}
