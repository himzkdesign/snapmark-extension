// Grainy, motion-blurred colour fields (the look of ElevenLabs' marketing cards), drawn on <canvas data-field="name">.
// Seeded, so every render is identical.

const FIELDS = {
  moss: { base: "#3d7a2b", colors: ["#5aa83f", "#4a9033", "#7cc25a", "#33692a", "#a6dc7e"], angle: -18, seed: 7 },
  amber: { base: "#9a6516", colors: ["#e3a52c", "#c98a1c", "#f2cf6a", "#6e4310", "#ffe19a"], angle: -24, seed: 11 },
  ember: { base: "#c33a24", colors: ["#f06a3a", "#e0452b", "#f7b39a", "#a8a4dc", "#ffd0a8"], angle: 28, seed: 5 },
  dusk: { base: "#8a8fe2", colors: ["#a3a6f2", "#7b7fd8", "#c8a0c8", "#e0855a", "#b9c4ff"], angle: -10, seed: 23, light: true },
  graphite: { base: "#1d1c1b", colors: ["#4a4744", "#2c2a28", "#6b6763", "#0e0d0c", "#8a8580"], angle: -20, seed: 3 },
}

function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function paint(canvas, spec) {
  const W = canvas.width, H = canvas.height
  const r = rng(spec.seed)
  const ctx = canvas.getContext("2d")
  // Paint on an oversized layer so blur and motion never pull transparent edges in.
  const P = Math.round(Math.max(W, H) * 0.12)
  const layer = document.createElement("canvas")
  layer.width = W + 2 * P
  layer.height = H + 2 * P
  const l = layer.getContext("2d")
  l.translate(P, P)

  // 1. Base and large soft colour clouds.
  l.fillStyle = spec.base
  l.fillRect(-P, -P, W + 2 * P, H + 2 * P)
  l.filter = `blur(${Math.round(W * 0.06)}px)`
  for (let i = 0; i < 9; i++) {
    l.globalAlpha = 0.5 + r() * 0.4
    l.fillStyle = spec.colors[i % spec.colors.length]
    l.beginPath()
    l.ellipse(r() * W, r() * H, W * (0.15 + r() * 0.3), H * (0.1 + r() * 0.25), r() * Math.PI, 0, Math.PI * 2)
    l.fill()
  }

  // 2. Long streaks along one direction.
  l.filter = `blur(${Math.round(W * 0.008)}px)`
  l.save()
  l.translate(W / 2, H / 2)
  l.rotate((spec.angle * Math.PI) / 180)
  for (let i = 0; i < 46; i++) {
    l.globalAlpha = 0.16 + r() * 0.4
    l.fillStyle = spec.colors[Math.floor(r() * spec.colors.length)]
    const len = W * (0.3 + r() * 0.8)
    const th = H * (0.01 + r() * 0.07)
    l.beginPath()
    l.ellipse((r() - 0.5) * W * 1.4, (r() - 0.5) * H * 1.4, len / 2, th, 0, 0, Math.PI * 2)
    l.fill()
  }
  l.restore()
  l.filter = "none"
  l.globalAlpha = 1

  // 3. Motion blur: average copies shifted along the streak direction.
  const a = (spec.angle * Math.PI) / 180
  const n = 16, reach = W * 0.08
  ctx.clearRect(0, 0, W, H)
  ctx.filter = `blur(${Math.max(2, Math.round(W * 0.004))}px)`
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1) - 0.5) * reach
    ctx.globalAlpha = 1 / (i + 1)
    ctx.drawImage(layer, Math.cos(a) * t - P, Math.sin(a) * t - P)
  }
  ctx.filter = "none"
  ctx.globalAlpha = 1

  // 4. Film grain.
  const img = ctx.getImageData(0, 0, W, H)
  const d = img.data
  const amount = spec.light ? 26 : 34
  for (let i = 0; i < d.length; i += 4) {
    const g = (r() - 0.5) * amount
    d[i] += g
    d[i + 1] += g
    d[i + 2] += g
  }
  ctx.putImageData(img, 0, 0)
}

for (const c of document.querySelectorAll("canvas[data-field]")) {
  const box = c.getBoundingClientRect()
  c.width = Math.round(box.width * devicePixelRatio)
  c.height = Math.round(box.height * devicePixelRatio)
  paint(c, FIELDS[c.dataset.field])
}
window.fieldsReady = true
