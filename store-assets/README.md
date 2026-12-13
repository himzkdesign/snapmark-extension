# Chrome Web Store images

`out/` holds the images to upload:

| File | Store slot |
| --- | --- |
| `1-hero.png` … `5-present.png` | Screenshots (1280 × 800) |
| `promo-small-440x280.png` | Small promo tile |

The style follows ElevenLabs' marketing: grainy, motion-blurred colour fields, a large regular-weight Inter headline and real product UI floating on top.

## How they're made

1. `src/real/` holds the website screenshots Snappd annotates (2880 × 1440).
2. `capture.mjs` opens the built extension (`dist/`) in headless Chrome, loads each screenshot, adds the notes, blur regions and mockup with real clicks, and saves the UI to `src/shots/` at 3×.
3. `src/slides.html` lays out the slides. `src/grain.js` paints the colour fields (seeded, so every render is the same).
4. `render.mjs` saves each slide to `out/`.

To rebuild after a UI change:

```bash
npm run build
python3 -m http.server 8765 &          # from the repo root
node store-assets/capture.mjs          # or one scene: annotate, blur, mockup, popup
node store-assets/render.mjs
```

The scripts need Google Chrome in `/Applications` (or set `CHROME` to its binary) and Node 22+.
