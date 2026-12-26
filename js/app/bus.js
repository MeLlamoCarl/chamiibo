/* Events between modules, so features never call each other's render functions.
   "ready": every feature has started, time for the first render.
   "library": saved dumps changed. "catalog": amiibo data changed. "keys": retail keys changed.
   "tab": { id } shown. "open-amiibo": { id } show the detail sheet of a dump. */
const target = new EventTarget();
export const on = (name, fn) => target.addEventListener(name, (e) => fn(e.detail));
export const emit = (name, detail) => target.dispatchEvent(new CustomEvent(name, { detail }));
