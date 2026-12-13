/** Measure tool: flood-fill region detection on the original screenshot pixels. */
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

}
