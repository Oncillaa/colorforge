![ColorForge — Oncilla Digital Archive, illustrative cover](docs/brand/cover.jpg)

**[Open the app online →](https://oncillaa.github.io/apps/colorforge/)** · [Downloads](https://github.com/Oncillaa/colorforge/releases) · [All 15 portable tools](https://github.com/Oncillaa/oncilla-offline-studio/releases/tag/v1.1.0)

# ColorForge

**[Русская инструкция →](README.ru.md)**

Turn an image into named CSS design tokens without uploading the image. Extract a short palette, sample a pixel, check whether two colors work as foreground/background and export the result. The opening landscape, **North Relay**, is an original, deterministic illustration drawn directly in the browser.

![Actual ColorForge workbench: North Relay, a contrast specimen and extracted colors](docs/desktop.png)

## Start here

```sh
npm start
```

Open **http://127.0.0.1:4174/**. Requires Node.js 20+. No `npm install`, account, API key or separate backend. The server listens on loopback only; Ctrl+C stops it.

**No tooling for the recipient:** run `npm run portable` once to create `dist/ColorForge.html`. This single file opens directly in a modern desktop browser and works without internet or Node. A hosted HTTPS copy works well on phones; Android file-preview apps vary.

## A quick color study

1. Try the **North Relay** example, open a PNG/JPEG/WebP, or drop an image onto the image area.
2. Choose **2–10 target colors**. **Keep accents** gives rarer groups more influence; **By area** prioritizes prominent regions. Few-color or transparent artwork may produce fewer swatches than requested.
3. Choose **Ink** or **Paper** and tap a swatch, click a pixel, or enter an opaque HEX value. Keyboard: focus the image, move with arrows (Shift = 10 preview pixels), press Enter to apply.
4. **Best pair** and the alternatives compare colors inside the palette. With only one color, white or black is used for the other end. Enabling a checkmark does not change the image or automatically fix the palette.
5. The token row under each swatch opens its name and **Base / Accent / Neutral** group. Rename `tone-01` to `surface`, for example, and **Export CSS** will contain `--cf-surface`. Changing extraction settings can discard token edits; the app asks first.
6. **Save palette** keeps colors and the selected pair, **not the original image**. Open **Saved palettes** to restore, remove or import a JSON backup. CSS and JSON downloads are also available in **Export CSS**.

<details><summary>Touch layout · Russian interface</summary>

<img src="docs/mobile.png" alt="Russian-language studio on a phone, including sampler, two chosen colors and token groups" width="340">

</details>

## What the numbers mean

- The studio works in **opaque sRGB**. Large images are reduced to a preview no larger than 1024 px on the longest side; the pixel probe reads that preview, not the untouched full-resolution file.
- The extraction pass reads a thumbnail up to 216 px on the longest side. It accumulates a bounded RGB histogram and clusters it in OKLab space. Fully transparent pixels contribute nothing; partial pixels count in proportion to opacity. Each cluster gets a representative color from its own bins. Percentages describe approximate share of the thumbnail, not exact full-resolution pixel counts.
- A partially transparent sample displays its opacity. When selected for the contrast bench, its **opaque RGB** is used. It is not composited over the checkerboard.
- Contrast uses relative luminance with the WCAG sRGB transfer curve. **AA:** 4.5:1 for normal text or 3:1 for large; **AAA:** 7:1 or 4.5:1. Large text is generally at least 18 pt regular or 14 pt bold. Grades use the *unrounded* ratio; the two-decimal display is truncated. See [W3C: minimum contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and [enhanced contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html).
- This checks a flat text/background pair, **not** a whole page: image overlays, transparency, actual font metrics, interactive states and the rest of accessibility are outside the calculation. Approximate palette extraction is not print proofing, ICC profile analysis or pixel-perfect color matching across displays.

## Data, limits and failure cases

The runtime has no third-party scripts, fonts, tracking, upload endpoint or remote color API. A hosted page still makes ordinary requests for its own static files. An uploaded file is decoded only on the current device. It is **not** included in saved palettes, JSON or CSS; JSON backups do contain the saved palette name and token names. If a palette inherits a filename you don't want to disclose, rename it before exporting.

- Still PNG/JPEG/WebP; ≤12 MiB, ≤24 megapixels and ≤8192 px on each side. SVG, GIF, animated PNG/WebP and unreadable files are rejected. Header checks bound declared dimensions before decode, with a second decoded-size check afterward.
- The on-device library holds up to **12 palettes** in this browser profile. Removing site data or using a temporary browser can erase it. If storage is unavailable, export JSON. A JSON backup is limited to 64 KiB; unknown formats, duplicate token names and invalid weights are rejected.
- CSS tokens use editable lowercase ASCII names of up to 24 characters. `ink` and `paper` are reserved for the contrast pair. The generated CSS contains only validated names and six-digit colors. Images are never embedded in it.

## Development and static deployment

```sh
npm run check
npm test
npm run portable
```

The dependency-free Node tests cover color conversion, extraction, alpha behavior, contrast thresholds, grouping, file-header/size validation, portable bundling and the real subpath entry. Optional browser QA uses Python and Playwright:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py --screenshots
```

It creates fictional test images locally, uploads them through the real file input, downloads CSS/JSON, exercises touch layouts, checks the standalone file and refreshes the actual README screenshots. Omit `--screenshots` to keep the repository unchanged. Mobile checks use Chromium touch emulation, not physical-device certification. A compatible preinstalled browser can be selected with `--chromium /path/to/chromium`.

To self-host, preserve the relative layout of **`index.html`, `src/` and `docs/mark.svg`**. The app has no root-only routes. `BASE_PATH=/apps/colorforge/` can also be supplied to the local server to verify a Pages-like nested deployment before publishing.

[MIT license](LICENSE).
