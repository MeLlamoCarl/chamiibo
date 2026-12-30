# Chamiibo Web

**The web app of the Chamiibo family.** It runs in the browser and keeps your amiibo backups on your phone, ready to
send to a [Chameleon Ultra](https://github.com/RfidResearchGroup/ChameleonUltra).

**Open it:** https://mellamocarl.github.io/chamiibo-web/ (add it to your Home Screen).

| Project | What it is | Needs |
| --- | --- | --- |
| **Chamiibo Web** (this repository) | Web app: your amiibo library in the browser | A browser |
| **Chamiibo Ultra** | Plugin that connects Chamiibo Web to the Chameleon. Installed from this repository | Chameleon Ultra GUI |
| **Chamiibo** | Native app that talks to the Chameleon by itself, without the web app or the plugin. In development, not released yet | - |

**Library**

- Import `.bin` dumps (TagMo, Chameleon Ultra GUI, etc.) or a `.zip` with all your folders.
  Folders become a filter, and importing a newer ZIP adds only what changed. Dumps without a
  password (PWD/PACK) are fixed automatically.
- Names, series and images come from [AmiiboAPI](https://github.com/N3evin/AmiiboAPI).
- Optional: load your own `key_retail.bin` to verify each dump is intact.
- Works offline once opened.

**With a Chameleon Ultra**, through the **Chamiibo Ultra** plugin for
[Chameleon Ultra GUI](https://github.com/GameTec-live/ChameleonUltraGUI). The web app opens
the plugin with a link (app 1.4.771 or newer from the App Store, plugin 0.8.1 or newer). On older
versions, and to bring identified amiibo back, you copy and paste a code.

- **Send to Chameleon:** load an amiibo into an emulator slot or write it to a blank NTAG215 card.
- **Select** up to 50 amiibo and use them in turn. The next one loads by itself after your console
  reads the current one, used ones are marked, and a list you left halfway can be resumed.
- **Identify** figures and cards, one or many at a time, and add the ones you are missing.

## Install the plugin

Chameleon Ultra GUI → **Plugins → Marketplace** → settings → add
`https://github.com/MeLlamoCarl/chamiibo-web`, then install **Chamiibo Ultra**.

## Privacy

Everything stays in your browser (IndexedDB). No dumps or keys are uploaded anywhere,
and this repository contains neither. Export a backup from Settings now and then.

## Development

Plain ES modules, no build step.

```bash
python3 -m http.server 8765        # then open http://localhost:8765
node tests/core.test.mjs <dir>     # needs your own dumps and key_retail.bin in <dir>
node tests/ui.mjs <dir>            # end to end in headless Chrome (macOS)
```

### Structure

| Folder | What it holds |
| --- | --- |
| `js/core` | Dumps, codes, ZIP and crypto. No DOM, so it also runs in Node |
| `js/data` | Library (memory + IndexedDB), catalog, keys, importer |
| `js/ui` | Pictures, incremental grid, filters, DOM helpers |
| `js/services` | Hand-off to the Chameleon Ultra GUI plugin |
| `js/features` | One file per feature, listed in `js/features/index.js` |
| `js/app` | Tabs, events between modules, updates |

To add a feature, create a file in `js/features` and add it to `index.js`, `index.html` and `sw.js`.
The version is in `js/version.js`.
Every deploy needs a new one: the app runs from its saved copy until the version changes.

## Notice

Not affiliated with Nintendo. Use only with amiibo you own.
