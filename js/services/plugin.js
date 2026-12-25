/* Hand-off to the Chamiibo Ultra plugin in Chameleon Ultra GUI. */
import { pluginLink } from "../core/codes.js";
import { PLUGIN_REPO } from "../config.js";
import { $$, toast } from "../ui/dom.js";

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy"); ta.remove(); return ok;
  }
}

/** Opens the app with this text. The app asks before running the plugin. */
export function openPlugin(text) {
  const url = pluginLink(text, PLUGIN_REPO);
  $$(".open-app").forEach((a) => { a.hidden = !url; if (url) a.href = url; });
  if (!url) return false;
  const a = document.createElement("a");
  a.href = url; document.body.appendChild(a); a.click(); a.remove();
  return true;
}

/** Copies first: app versions without plugin links just open, and the user pastes. */
export async function sendCode(code) {
  const copied = await copy(code), opened = openPlugin(code);
  if (!copied && !opened) toast("Could not copy");
  return copied || opened;
}
