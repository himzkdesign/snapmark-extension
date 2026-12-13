// Drives the built extension (dist/) in headless Chrome and saves real UI screenshots for the store slides.
// Usage: npm run build, serve the repo root on :8765 (python3 -m http.server 8765), then node store-assets/capture.mjs [scene]
import { readFileSync } from "node:fs"
import { launch } from "./cdp.mjs"

const HERE = new URL(".", import.meta.url).pathname
const SHOTS = `${HERE}src/shots`
const BASE = "http://127.0.0.1:8765"
const only = process.argv[2]

const CHROME_STUB = `window.chrome = {
  storage: { local: { get: async () => ({}), remove: async () => {}, set: async () => {} } },
  tabs: { getCurrent: async () => null, query: async () => [{ id: 7, url: "https://fieldnote.example/" }] },
  commands: { getAll: async () => [{ name: "_execute_action", shortcut: "⌥⇧S" }] },
  runtime: { sendMessage: async () => {}, onMessage: { addListener() {} } },
}`

async function annotator(p, shot) {
  await p.goto(`${BASE}/dist/annotator.html`)
  const data = "data:image/png;base64," + readFileSync(`${HERE}src/real/${shot}.png`).toString("base64")
  await p.eval(`new Promise((res) => { const r = indexedDB.open("SnapMarkDB", 1); r.onupgradeneeded = () => r.result.createObjectStore("screenshots");
    r.onsuccess = () => { const tx = r.result.transaction("screenshots", "readwrite"); tx.objectStore("screenshots").put({ dataUrl: ${JSON.stringify(data)}, type: "visible" }, "current"); tx.oncomplete = () => res(1) } })`)
  await p.goto(`${BASE}/dist/annotator.html`)
  await p.sleep(1000)
  return mapper(p)
}

/** Maps a point on the demo page (1440 CSS px wide) to the screenshot on screen, as it is laid out now. */
async function mapper(p) {
  const r = JSON.parse(await p.eval(`JSON.stringify(document.querySelector("canvas").getBoundingClientRect())`))
  const k = r.width / 1440
  return { at: (x, y) => [r.x + x * k, r.y + y * k], rect: r }
}

/** Centre of the first element matching a selector (and optional text). */
async function center(p, sel, text) {
  const v = await p.eval(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => ${text ? `e.textContent.trim().includes(${JSON.stringify(text)})` : "true"});
    if (!el) return null; const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })()`)
  if (!v) throw new Error(`not found: ${sel} ${text ?? ""}`)
  return v
}
const clickEl = async (p, sel, text) => p.click(...(await center(p, sel, text)))

async function note(p, text, category, area, pin) {
  const m = await mapper(p)
  if (area) await p.drag(...m.at(area[0], area[1]), ...m.at(area[2], area[3]))
  else await p.click(...m.at(...pin))
  await p.type(text)
  if (category) {
    const trigger = await p.eval(`(() => { let el = document.querySelector("textarea"); while (el && !el.querySelector("button[aria-haspopup=menu]")) el = el.parentElement;
      const b = el.querySelector("button[aria-haspopup=menu]"); if (b.textContent.trim() === ${JSON.stringify(category)}) return null;
      const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
    if (trigger) {
      await p.click(...trigger)
      await clickEl(p, "[role=menuitemradio]", category)
    }
  }
  await clickEl(p, "button", "Save")
  await p.sleep(400)
}

// Points are in the source screenshot's CSS px (the screenshots are 1440 x 720).
const scenes = {
  async annotate(p) {
    await p.viewport(1280, 800, 3)
    await annotator(p, "site-a")
    await note(p, "Match the hero card's 16px radius on this button.", "UI", null, [1395, 39])
    await note(p, "Search field overlaps the caption on small screens.", "Bug", null, [828, 649])
    await note(p, "Is this the final cover image?", "Question", null, [210, 560])
    await note(p, "Line breaks after full-stack. Rebalance the two lines?", "Copy", [346, 352, 1040, 498])
    await p.mouse("mouseMoved", 1200, 790)
    await p.sleep(600)
    await p.screenshot(`${SHOTS}/ui-annotate.png`)
  },
  async blur(p) {
    await p.viewport(1280, 800, 3)
    await annotator(p, "site-b")
    await clickEl(p, "button", "Blur")
    for (const r of [[76, 484, 452, 550], [36, 596, 1348, 656]]) {
      const m = await mapper(p)
      await p.drag(...m.at(r[0], r[1]), ...m.at(r[2], r[3]))
    }
    await p.key("Escape", "Escape", 27)
    await p.mouse("mouseMoved", 1200, 790)
    await p.sleep(600)
    await p.screenshot(`${SHOTS}/ui-blur.png`)
  },
  async mockup(p) {
    await p.viewport(1280, 800, 3)
    await annotator(p, "site-a")
    await clickEl(p, "button", "Mockup")
    await p.sleep(300)
    await clickEl(p, "button", "Browser")
    await clickEl(p, "[aria-label=Peach]")
    await p.mouse("mouseMoved", 1200, 790)
    await p.sleep(600)
    await p.screenshot(`${SHOTS}/ui-mockup.png`)
  },
  async popup(p) {
    await p.viewport(288, 320, 3)
    await p.goto(`${BASE}/dist/popup.html`)
    await p.sleep(500)
    const h = await p.eval(`document.body.firstElementChild.getBoundingClientRect().height`)
    await p.screenshot(`${SHOTS}/ui-popup.png`, { x: 0, y: 0, width: 288, height: h })
  },
}

const p = await launch()
await p.addInitScript(CHROME_STUB)
for (const [name, run] of Object.entries(scenes)) if (!only || only === name) await run(p)
await p.close()
