// Minimal Chrome DevTools Protocol driver for the store-asset scripts (Node 22+, no dependencies).
import { spawn } from "node:child_process"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function launch() {
  const port = 9300 + Math.floor(Math.random() * 500)
  const proc = spawn(CHROME, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), "snappd-store-"))}`,
    "--hide-scrollbars",
    "--force-color-profile=srgb",
    "--no-first-run",
    "about:blank",
  ], { stdio: "ignore", detached: true })
  let target
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200)
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      target = list.find((t) => t.type === "page")
    } catch { /* not up yet */ }
  }
  if (!target) throw new Error("Chrome did not start")
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener("open", r, { once: true }))
  let id = 0
  const pending = new Map()
  const listeners = []
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
    } else if (msg.method) listeners.forEach((l) => l(msg))
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  await send("Page.enable")
  await send("Runtime.enable")

  const page = {
    send,
    sleep,
    async viewport(width, height, scale = 2) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false })
    },
    async goto(url) {
      const loaded = new Promise((r) => {
        const l = (m) => m.method === "Page.loadEventFired" && (listeners.splice(listeners.indexOf(l), 1), r())
        listeners.push(l)
      })
      await send("Page.navigate", { url })
      await loaded
      await send("Runtime.evaluate", { expression: "document.fonts.ready", awaitPromise: true })
      await sleep(400)
    },
    async eval(expression) {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    },
    async addInitScript(source) {
      await send("Page.addScriptToEvaluateOnNewDocument", { source })
    },
    async mouse(type, x, y, extra = {}) {
      await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: type === "mouseMoved" ? 0 : 1, ...extra })
    },
    async click(x, y) {
      await page.mouse("mouseMoved", x, y)
      await page.mouse("mousePressed", x, y)
      await page.mouse("mouseReleased", x, y)
      await sleep(250)
    },
    async drag(x1, y1, x2, y2, steps = 12) {
      await page.mouse("mouseMoved", x1, y1)
      await page.mouse("mousePressed", x1, y1)
      for (let i = 1; i <= steps; i++) {
        await page.mouse("mouseMoved", x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps, { buttons: 1 })
      }
      await page.mouse("mouseReleased", x2, y2)
      await sleep(300)
    },
    async type(text) {
      await send("Input.insertText", { text })
      await sleep(100)
    },
    async key(key, code = key, keyCode = 0, modifiers = 0) {
      for (const type of ["rawKeyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: keyCode, modifiers })
      }
      await sleep(150)
    },
    async screenshot(path, clip) {
      const { writeFileSync } = await import("node:fs")
      const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) })
      writeFileSync(path, Buffer.from(r.data, "base64"))
    },
    async close() {
      ws.close()
      try { process.kill(-proc.pid, "SIGKILL") } catch { proc.kill("SIGKILL") }
    },
  }
  return page
}
