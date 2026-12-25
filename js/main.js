import features from "./features/index.js";
import { mount } from "./app/shell.js";
import { start as startUpdates } from "./app/updates.js";
import * as library from "./data/library.js";
import * as catalog from "./data/catalog.js";
import { emit } from "./app/bus.js";
import { toast } from "./ui/dom.js";

// Saved data first, then one single render with everything in place.
const failed = await Promise.all([library.load(), catalog.loadSaved()]).then(() => null, (e) => e);
mount(features);
if (failed) toast(`Could not open your library: ${failed.message}`);
startUpdates();
catalog.refresh().catch(() => emit("catalog-error"));
window.__chamiibo = { all: async () => library.all() }; // test hook
