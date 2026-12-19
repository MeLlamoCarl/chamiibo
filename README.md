# Chamiibo

A small web app to keep your amiibo backups on your phone and send them to a
[Chameleon Ultra](https://github.com/RfidResearchGroup/ChameleonUltra).

**Open it:** https://mellamocarl.github.io/chamiibo/ (add it to your Home Screen).

- Import `.bin` dumps (TagMo, Chameleon Ultra GUI, etc.). Dumps without a password
  (PWD/PACK) are fixed automatically.
- Names, series and images come from [AmiiboAPI](https://github.com/N3evin/AmiiboAPI).
- Optional: load your own `key_retail.bin` to verify each dump is intact.
- **Send to Chameleon** copies a code you paste into the **Chamiibo Ultra** plugin
  of [Chameleon Ultra GUI](https://github.com/GameTec-live/ChameleonUltraGUI). The plugin
  loads the amiibo into an emulator slot or writes it to a blank NTAG215 card.

## Install the plugin

Chameleon Ultra GUI → **Plugins → Marketplace** → settings → add
`https://github.com/MeLlamoCarl/chamiibo`, then install **Chamiibo Ultra**.

## Privacy

Everything stays in your browser (IndexedDB). No dumps or keys are uploaded anywhere,
and this repository contains neither. Export a backup from Settings now and then.

## Development

Plain HTML/CSS/JS, no build step.

```bash
python3 -m http.server 8765        # then open http://localhost:8765
node tests/core.test.js <dir>      # needs your own dumps and key_retail.bin in <dir>
```

Not affiliated with Nintendo. Use only with amiibo you own.
