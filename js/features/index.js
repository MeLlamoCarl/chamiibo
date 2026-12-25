/* Every feature of the app. To add one: create a module here, import it and put it in the list
   (then add the file to sw.js and index.html; tests/core.test.mjs tells you if you forget).
   A feature is an object; every part except id is optional:
     id        unique name
     tab       { label } gives it its own tab, with `view` as content
     view      HTML of its tab
     action    HTML button for the library toolbar
     banner    HTML shown above the library
     settings  HTML card for the Settings tab
     overlay   HTML of dialogs and bars
     init()    runs once, with all the HTML in place and the saved data loaded
   Features talk through js/app/bus.js and read data from js/data, not from each other. */
import library from "./library.js";
import select from "./select.js";
import identify from "./identify.js";
import importer from "./import.js";
import detail from "./detail.js";
import setup from "./setup.js";
import keys from "./retail.js";
import backup from "./backup.js";
import settings from "./settings.js";

export default [library, select, identify, importer, detail, setup, keys, backup, settings];
