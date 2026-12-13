# Snappd

A Chrome extension (Manifest V3) for capturing and annotating screenshots: numbered note pins, blur, spacing measurement and device-frame mockups, exported as a PNG.

Built with React 19, Vite, Tailwind CSS v4 and [shadcn/ui](https://ui.shadcn.com) (radix-nova style), on an 8pt spacing system. See [DESIGN.md](DESIGN.md).

## Develop

```bash
npm install
npm run dev      # rebuilds dist/ on every change
npm run build    # spacing check + typecheck + production build into dist/
npm run lint     # ESLint
npm run lint:spacing
npm run zip      # build + package dist/ as snappd-<version>.zip for the Chrome Web Store
```

Load it in Chrome:

1. Run `npm run build` (or `npm run dev`).
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the **`dist/`** folder.
4. After rebuilding, click the reload icon on the Snappd card.

## How it works

1. **Popup** (`src/popup`) captures the visible tab with `chrome.tabs.captureVisibleTab`. For a full page, it injects `public/content/capture.js`, which scrolls the page and asks the service worker (`public/background/service-worker.js`) for one capture per viewport, then stitches them together.
2. The image goes to the annotator through IndexedDB (`src/lib/screenshot-idb.ts`). The annotator deletes it as soon as it has loaded it.
3. The **annotator** (`src/annotator`) opens in a new tab.

| Path | What it holds |
| --- | --- |
| `editor.ts` | State store, used by React through `useSyncExternalStore`. Holds undo/redo history, tools, card layout and export. |
| `render.ts` | Canvas drawing: the mockup frame, the scene, and the flattened PNG export. |
| `layout.ts` | Places each note card beside its pin or area. It picks the side and slides the card so it covers no other card, area or pin, and its connector crosses no card. When nothing fits inside, the card moves to a margin added around the canvas. |
| `measure.ts` | Finds UI regions with a flood fill over the screenshot's pixels. |
| `components/` | Top bar, tool rail and inspector, canvas stage with zoom bar, annotation cards, measure overlay, inspector controls (`controls.tsx`). |
| `exportActions.ts` | Copy, and download as PNG or JPG (buttons and shortcuts share them). |

Each annotator tab keeps its screenshot in IndexedDB under `tab:<id>`, so reloading the tab keeps it. The service worker deletes it when the tab closes. Closing or reloading with notes, blurs or a mockup asks for confirmation first.

Annotations and blur regions are stored in **screenshot coordinates**, so changing the mockup frame or the card margin never moves them. Undo history stores mockup *settings*, not rendered images.

### Annotations

- **Click** to drop a pin, or **drag** to highlight an area (a drag under 8px still counts as a click). Pins and areas stay on the screenshot.
- **Click an area** to open its note. While it's open, drag the area to move it or its handles to resize it, or use the arrow keys (Shift for 10px). Small areas show only corner handles, outside the area, so the inside still moves it. Where areas are nested, a click picks the smallest. Dragging inside an area draws a new one, and holding ⌥ drops a pin there.
- An area's pin sits **just outside** it, on the side facing its card, so it never covers what was highlighted.
- **Cards place themselves**: see `layout.ts`. Drag a card to snap it to another side, and choose *Reset card position* in its category menu to go back to automatic placement.
- **Properties** (the sliders button on an open card): the area's size, or a colour (taken from the area's most common colour, and changed with the eyedropper). A note can have properties and no text.

## Shortcuts

| Key | Action |
| --- | --- |
| `⌥⇧S` | Open the Snappd popup (change it at `chrome://extensions/shortcuts`) |
| `H` `A` `B` `D` `M` | Hand, Annotate, Blur, Measure, Mockup |
| `Enter` / `Shift+Enter` | Save a note / start a new line |
| `Esc` | Cancel the note, deselect the blur region, or reset the measurement |
| `Delete` | Remove the selected blur region, or the open note (when its text field isn't focused) |
| `←` `↑` `→` `↓` | Nudge the open note's area or pin by 1px (`Shift`: 10px), when its text field isn't focused |
| `⌥` + click | Drop a pin inside a highlighted area |
| `⌘Z` / `⌘⇧Z` | Undo / redo |
| `⌘S` | Download PNG |
| `⌘+` / `⌘−` / `⌘0` | Zoom in / out / fit (pinch or ⌘-scroll also zooms) |
| `⌘C` | Copy the image (when no text is selected) |
| `⌘V` | Paste an image to annotate (when no screenshot is open) |

## Project layout

```
public/          manifest.json, icons, service worker, capture script (copied to dist/ as-is)
src/components/  shadcn/ui components (adjusted to the 8pt grid)
src/popup/       popup page
src/annotator/   annotator page
src/lib/         shared helpers (IndexedDB handoff, spacing scale, filenames)
scripts/         check-spacing.mjs (8pt guard)
legacy/          the original v1 vanilla-JS extension, kept for reference
```
