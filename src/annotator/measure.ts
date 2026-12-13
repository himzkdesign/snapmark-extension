/** Measure tool: flood-fill region detection on the original screenshot pixels. Also samples colours for notes. */
import { MEASURE_TOLERANCE } from "./constants"
import type { Rect } from "./types"

export class PixelBuffer {
  private readonly data: Uint8ClampedArray
  readonly width: number
  readonly height: number
  /** 1 = pixel belongs to the last filled region. Reused between fills. */
  private readonly visited: Uint8Array
  private touched: number[] = []
  private last: Rect | null = null

  constructor(image: HTMLImageElement) {
    this.width = image.naturalWidth
    this.height = image.naturalHeight
    const tmp = document.createElement("canvas")
    tmp.width = this.width
    tmp.height = this.height
    const c = tmp.getContext("2d", { willReadFrequently: true })!
    c.drawImage(image, 0, 0)
    this.data = c.getImageData(0, 0, this.width, this.height).data
    this.visited = new Uint8Array(this.width * this.height)
  }

  private dist(i: number, r: number, g: number, b: number, a: number) {
    const d = this.data
    return Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) + Math.abs(d[i + 3] - a)
  }

  /** Bounding box (screenshot px) of the uniform region under (x, y), or null. */
  regionAt(x: number, y: number): Rect | null {
    const { width: W, height: H, data, visited } = this
    const px = Math.floor(x)
    const py = Math.floor(y)
    if (px < 0 || py < 0 || px >= W || py >= H) return null
    const seedIdx = py * W + px
    // Still inside the region we filled last time: same answer, no work.
    if (visited[seedIdx] && this.last) return this.last

    for (const i of this.touched) visited[i] = 0
    this.touched = []

    const si = seedIdx * 4
    const r = data[si]
    const g = data[si + 1]
    const b = data[si + 2]
    const a = data[si + 3]
    if (a < 8) return (this.last = null)

    let minX = px
    let maxX = px
    let minY = py
    let maxY = py
    const stack = [seedIdx]
    while (stack.length) {
      const idx = stack.pop()!
      if (visited[idx]) continue
      if (this.dist(idx * 4, r, g, b, a) > MEASURE_TOLERANCE) continue
      visited[idx] = 1
      this.touched.push(idx)
      const cx = idx % W
      const cy = (idx - cx) / W
      if (cx < minX) minX = cx
      if (cx > maxX) maxX = cx
      if (cy < minY) minY = cy
      if (cy > maxY) maxY = cy
      if (cx > 0) stack.push(idx - 1)
      if (cx < W - 1) stack.push(idx + 1)
      if (cy > 0) stack.push(idx - W)
      if (cy < H - 1) stack.push(idx + W)
    }
    this.last = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
    return this.last
  }

  /** Hex colour of the pixel at (x, y), clamped to the image. */
  colorAt(x: number, y: number): string {
    const px = Math.max(0, Math.min(this.width - 1, Math.floor(x)))
    const py = Math.max(0, Math.min(this.height - 1, Math.floor(y)))
    const i = (py * this.width + px) * 4
    return toHex(this.data[i], this.data[i + 1], this.data[i + 2])
  }

  /**
   * The most common colour in an area (its background, usually), as hex. Colours are
   * bucketed (4 bits a channel) and the winning bucket is averaged; large areas are
   * sampled on a grid of about 40 000 points.
   */
  dominantColor(r: Rect): string {
    const x0 = Math.max(0, Math.floor(r.x))
    const y0 = Math.max(0, Math.floor(r.y))
    const x1 = Math.min(this.width, Math.ceil(r.x + r.w))
    const y1 = Math.min(this.height, Math.ceil(r.y + r.h))
    if (x1 <= x0 || y1 <= y0) return this.colorAt(r.x, r.y)
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 40_000)))
    const buckets = new Map<number, [number, number, number, number]>()
    let best: [number, number, number, number] | null = null
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        const i = (y * this.width + x) * 4
        if (this.data[i + 3] < 8) continue
        const red = this.data[i]
        const green = this.data[i + 1]
        const blue = this.data[i + 2]
        const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4)
        let b = buckets.get(key)
        if (!b) buckets.set(key, (b = [0, 0, 0, 0]))
        b[0] += red
        b[1] += green
        b[2] += blue
        b[3] += 1
        if (!best || b[3] > best[3]) best = b
      }
    }
    if (!best) return this.colorAt(r.x, r.y)
    return toHex(best[0] / best[3], best[1] / best[3], best[2] / best[3])
  }
}

function toHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")
}
