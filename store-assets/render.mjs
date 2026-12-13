// Renders src/slides.html to the Chrome Web Store images in out/.
// Serve the repo root on :8765 first (python3 -m http.server 8765).
import { mkdirSync } from "node:fs"
import { launch } from "./cdp.mjs"

const OUT = new URL("./out/", import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const p = await launch()
await p.viewport(1400, 800, 1)
await p.goto("http://127.0.0.1:8765/store-assets/src/slides.html")
await p.eval(`new Promise((r) => { const t = setInterval(() => window.fieldsReady && (clearInterval(t), r()), 50) })`)
const shots = [["s1", "1-hero"], ["s2", "2-capture"], ["s3", "3-annotate"], ["s4", "4-blur"], ["s5", "5-present"], ["tile", "promo-small-440x280"]]
for (const [id, name] of shots) {
  const r = JSON.parse(await p.eval(`(() => { const b = document.getElementById("${id}").getBoundingClientRect(); return JSON.stringify({ x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }) })()`))
  await p.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: Math.ceil(r.y + r.height), deviceScaleFactor: 1, mobile: false })
  await p.sleep(200)
  await p.screenshot(`${OUT}${name}.png`, r)
}
await p.close()
console.log("rendered", shots.length)
