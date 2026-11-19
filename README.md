# Han Reader — Chinese Popup Dictionary

A Chrome (Manifest V3) extension for reading Simplified or Traditional Chinese
on any webpage. Hover or click a word to see pinyin (with tone marks) and
English definitions in a popup.

## Features

- Works on **both Simplified and Traditional** Chinese — CC-CEDICT indexes
  both forms, and shows the other form alongside the definition when they differ.
- **Hover mode**: point at a word, get an instant tooltip.
- **Click mode**: click a word to pin an open popup (good for dense pages).
- **Selection lookup**: drag-select a phrase, or right-click → "Look up", to
  look up multi-character phrases/idioms directly, with a per-word breakdown
  if the whole selection isn't a single dictionary entry.
- Longest-match word segmentation, so compound words (电脑/電腦, 你好, chengyu
  idioms, etc.) resolve as one word instead of single characters.
- Tone-colored pinyin, adjustable popup size/hover delay, all settings in the
  toolbar popup or the full options page.
- 100% local: the ~124k-entry CC-CEDICT dictionary is bundled in the
  extension and indexed in-browser. No page content or lookups are ever sent
  anywhere.

## Load it in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select this folder: `/home/kali/Projects/zh-reader-extension`
5. Visit any Chinese page (e.g. a Wikipedia article in 中文) and hover over text.

## Files

- `manifest.json` — MV3 manifest
- `content.js` — hover/click/selection detection + popup UI (runs on every page)
- `lib/dict.js` — lazy dictionary loader, word index, longest-match segmenter
- `lib/pinyin.js` — numbered-tone → accented-tone pinyin converter
- `background.js` — right-click context menu for selection lookup
- `popup.html/js/css` — toolbar popup (quick settings)
- `options.html/js` — full settings page + credits
- `dict/cedict.json` — CC-CEDICT, converted to compact JSON at build time

## Known limitations (v1)

- Forward-match starts exactly at the character under the cursor — hovering
  the *second* character of a two-character word matches starting from there,
  same trade-off popular extensions like Zhongwen make. Drag-selecting the
  full word/phrase always gives an exact match regardless.
- Word matching doesn't cross inline HTML tag boundaries (e.g. a word split
  across `<b>` and plain text) — rare in practice.

## Credits

Dictionary: [CC-CEDICT](https://cc-cedict.org/), © CC-CEDICT contributors,
licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
