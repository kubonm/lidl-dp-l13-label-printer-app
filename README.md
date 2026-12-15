# LIDL Label Maker · LIDL Štítkovačka · LIDL Etikettendrucker

Design and print labels on the Bluetooth label printer sold by Lidl (Tronic / Silvercrest, model **DP-L13**) straight from your browser. No phone app, no account, no server, nothing to install.

**[Open the app](https://kubonm.github.io/lidl-dp-l13-label-printer-app/)**

> An independent open-source project. Not affiliated with, endorsed by or supported by Lidl. Brand names belong to their owners and are used only to say which printer this works with.

![The editor](docs/screenshot.png)

Made by [kjubounmedia](https://kjubounmedia.com) & AI. Source code: [GitHub](https://github.com/kubonm/lidl-dp-l13-label-printer-app), [git.kjubounmedia.com](https://git.kjubounmedia.com/kubonm/lidl-dp-l13-label-printer-app).

## Use it

1. Open [the app](https://kubonm.github.io/lidl-dp-l13-label-printer-app/) in **Chrome, Edge or Opera** on Windows, macOS, Linux, ChromeOS or Android. Firefox, Safari and all iPhone/iPad browsers lack Web Bluetooth; there you can design labels and save them as PNG, but not print.
2. Turn the printer on and close the phone app. The printer accepts one connection at a time.
3. Click **Connect printer** and pick it from the list. Do not pair it in the system settings.

On Linux, Web Bluetooth may have to be enabled at `chrome://flags/#enable-experimental-web-platform-features`. Brave has it off by default, see `brave://flags`.

## What it does

- Visual editor: text, QR codes, barcodes, images, icons and shapes. Drag, resize, rotate, snap, undo.
- The preview shows the exact dots that will be printed. A real-size view, calibrated with a bank card, shows the label as large as it will be.
- Striped margins at the ends of the label show where the print may be cut off, with a warning for anything inside them.
- QR codes and DataMatrix for links, text, Wi-Fi login and contact cards; Code 128, EAN-13 and EAN-8 barcodes.
- Payment codes: PAY by square (Slovakia), QR Platba (Czechia) and EPC QR (SEPA). Check them with your banking app before use.
- Scan a barcode with the camera or from a photo and print a copy. QR codes are read only where the browser supports it (Android, macOS).
- Photos and logos with live previews of five rendering styles, brightness, contrast, sharpness and edge trimming.
- Big text spread over several labels.
- **Batch printing from Excel:** drop in an `.xlsx` or `.csv` file, click the columns you want on the label, pick rows, edit cells, and take the number of copies from a column. Number, currency and date formats are kept. Up to 5000 rows.
- Numbering: `{{n}}`, `{{n:0000}}`, or letters with `{{n:A}}`. It can continue next time where it stopped.
- Forms: put `{{Name}}` on a label and fill it in before printing. Dates can be moved, as in `{{Cooked+90}}`.
- Continue an interrupted series from any label, for example after changing the roll.
- Share a label as a link. The whole label is inside the link, nothing is uploaded.
- Strips for breaker boxes and patch panels, cable flags and cable wraps.
- Print a whole series or only the label on screen, reprint recent labels, turn by 180° or mirror for the back of glass.
- Dates: `{{date}}`, `{{date+30}}`, `{{date:DD.MM.YYYY}}`, `{{time}}`.
- 23 templates, 76 icons, saved labels, export and import as a file.
- Die-cut labels of any length and continuous tape.
- Tape alignment, print shift, tear-off position and auto-off time.
- English, Slovak, German, Czech, Polish and Hungarian.
- Can be installed as an app on a computer or Android and works offline. On Android it also appears in the share menu, on a computer it can open `.xlsx` and `.csv` files.

Everything stays in your browser.

## The printer

Lidl currently sells it as the [TRONIC thermal label printer](https://www.lidl.sk/p/tronic-termotlaciaren-stitkov/p100409769) (product number 100409769); units have also been sold under the Silvercrest name. The official phone app is Pocket Printer (`com.printer.lidloffice`).

According to the product page:

| | |
|---|---|
| Printing | black and white, thermal, no ink |
| Labels | 14 × 30 mm, one roll of 205 included; other rolls with the same properties and size fit |
| Connection | Bluetooth 5.3 |
| Battery | Li-ion 18500, 1200 mAh, charged over USB-C (5 V, 1 A) |
| Size and weight | about 9.9 × 7.4 × 4.5 cm, 140 g |

Measured on a real unit: 8 dots per mm (203 dpi), 96 dots across the tape, so the printed area is 12 mm high.

## Supported models

| Printer | State |
|---|---|
| Lidl Tronic / Silvercrest DP-L13 (`L13_…`), firmware V3.05 | Protocol tested on real hardware with 30 mm die-cut labels |
| AiYin D11s / D12, Fichero | Untested, based on [0xMH/fichero-printer](https://github.com/0xMH/fichero-printer) |
| Other printers of the LuckPrinter family with a 96-dot head | Untested, may work |

Continuous tape is implemented but has not been tried on a real printer yet. If you have another model, please report how it went; printer profiles are at the top of [js/printer.js](js/printer.js).

## Host it

The app is a folder of static files with no build step.

- **GitHub Pages:** Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.
- **Any web server with HTTPS:** copy the folder there as it is.
- **Locally:** `git clone https://git.kjubounmedia.com/kubonm/lidl-dp-l13-label-printer-app.git`, then open `index.html`, or run `python -m http.server` in the folder and open <http://localhost:8000>.

Browsers allow Bluetooth only on `https://`, `localhost` and local files.

## Develop

| File | Purpose |
|---|---|
| `js/printer.js` | Bluetooth driver and printer profiles |
| `js/sheet.js` | reads Excel and CSV files |
| `js/label.js` | label document, series, rendering to dots |
| `js/codes.js`, `js/codes2.js` | QR, Code 128 and EAN; DataMatrix, contact and payment codes |
| `js/scan.js` | barcode reader for browsers without one |
| `js/app.js` | editor |
| `js/lang/` | translations, one file per language |
| `sw.js`, `manifest.webmanifest` | offline use and installation |
| `js/templates.js`, `js/icons.js` | starter labels and icons |
| `tests/` | open `tests/` in a browser; includes a simulated printer |

There are no dependencies. The printer protocol is described in [PROTOCOL.md](PROTOCOL.md).

**Adding a language:** copy `js/lang/en.js`, translate it, and list the new file in `index.html`, `tests/index.html` and `sw.js`. The tests report anything missing.

## Thanks

[atctwo](https://atctwo.net/posts/2024/07/16/thermal-printer.html) for the first write-up about the L13, and [0xMH/fichero-printer](https://github.com/0xMH/fichero-printer) for documenting the related D11s.

## License

[MIT](LICENSE), made by [kjubounmedia](https://kjubounmedia.com) & AI.
