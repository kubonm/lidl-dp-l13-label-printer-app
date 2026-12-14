# LIDL Label Maker · LIDL Štítkovačka · LIDL Etikettendrucker

Design and print labels on the Bluetooth label printer sold by Lidl (Tronic / Silvercrest, model **DP-L13**) straight from your browser. No phone app, no account, no server, nothing to install.

> An independent open-source project. Not affiliated with, endorsed by or supported by Lidl. Brand names belong to their owners and are used only to say which printer this works with.

![The editor](docs/screenshot.png)

## Use it

1. Open the app in **Chrome, Edge or Opera** on Windows, macOS, Linux, ChromeOS or Android. Firefox, Safari and all iPhone/iPad browsers lack Web Bluetooth; there you can design labels and save them as PNG, but not print.
2. Turn the printer on and close the phone app. The printer accepts one connection at a time.
3. Click **Connect printer** and pick it from the list. Do not pair it in the system settings.

On Linux, Web Bluetooth may have to be enabled at `chrome://flags/#enable-experimental-web-platform-features`. Brave has it off by default, see `brave://flags`.

## What it does

- Visual editor: text, QR codes, barcodes, images, icons and shapes. Drag, resize, rotate, snap, undo.
- The preview shows the exact dots that will be printed.
- QR codes for links, text and Wi-Fi login; Code 128, EAN-13 and EAN-8 barcodes.
- **Batch printing from Excel:** drop in an `.xlsx` or `.csv` file, click the columns you want on the label, pick rows, edit cells, and take the number of copies from a column. Number, currency and date formats are kept. Up to 5000 rows.
- Numbering: `{{n}}`, `{{n:0000}}`, or letters with `{{n:A}}`.
- Strips for breaker boxes and patch panels, cable flags and cable wraps.
- Print a whole series or only the label on screen, reprint recent labels, turn by 180° or mirror for the back of glass.
- Dates: `{{date}}`, `{{date+30}}`, `{{date:DD.MM.YYYY}}`, `{{time}}`.
- Templates, saved labels, export and import as a file.
- Die-cut labels of any length and continuous tape.
- Tape alignment, print shift, tear-off position and auto-off time.
- English, Slovak and German. Works offline once it has been opened from a website.

Everything stays in your browser.

## Printers

| Printer | State |
|---|---|
| Lidl Tronic / Silvercrest DP-L13 (`L13_…`), firmware V3.05 | Protocol tested on real hardware with 30 mm die-cut labels |
| AiYin D11s / D12, Fichero | Untested, based on [0xMH/fichero-printer](https://github.com/0xMH/fichero-printer) |
| Other printers of the LuckPrinter family with a 96-dot head | Untested, may work |

Continuous tape is implemented but has not been tried on a real printer yet. If you have another model, please report how it went; printer profiles are at the top of [js/printer.js](js/printer.js).

## Host it

The app is a folder of static files with no build step.

- **GitHub Pages:** Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.
- **Locally:** open `index.html`, or run `python -m http.server` in the folder and open <http://localhost:8000>.

Browsers allow Bluetooth only on `https://`, `localhost` and local files.

## Develop

| File | Purpose |
|---|---|
| `js/printer.js` | Bluetooth driver and printer profiles |
| `js/sheet.js` | reads Excel and CSV files |
| `js/label.js` | label document, series, rendering to dots |
| `js/codes.js` | QR, Code 128 and EAN encoders |
| `js/app.js` | editor |
| `js/i18n.js` | translations, one row per string |
| `js/templates.js`, `js/icons.js` | starter labels and icons |
| `tests/` | open `tests/` in a browser; includes a simulated printer |

There are no dependencies. The printer protocol is described in [PROTOCOL.md](PROTOCOL.md).

**Adding a language:** add its code to `LANGS` in `js/i18n.js` and one more column to every row. The tests report anything missing.

## Thanks

[atctwo](https://atctwo.net/posts/2024/07/16/thermal-printer.html) for the first write-up about the L13, and [0xMH/fichero-printer](https://github.com/0xMH/fichero-printer) for documenting the related D11s.

## License

[MIT](LICENSE)
