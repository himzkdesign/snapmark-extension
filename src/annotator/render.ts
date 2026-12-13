/**
 * Canvas drawing: mockup compositing, the live scene and the flattened export.
 * Pure functions — no React, no store access.
 */
import { HALF_STEP, space } from "@/lib/spacing"
import {
  ANNOTATE_HANDLE_SIZE,
  ANNOTATE_RECT_RADIUS,
  BLUR_HANDLE_SIZE,
  BORDER_WIDTH_MAX,
  categoryColor,
  categoryLabel,
  MOCKUP_BAR_H,
  PIN_R,
  PIN_RING_R,
  wallpaperById,
} from "./constants"
import { NO_MARGIN } from "./layout"
import type {
  Annotation,
  BaseLayer,
  CardPlacement,
  DocState,
  Draft,
  Margin,
  MockupState,
  Rect,
  Shadow,
} from "./types"

export const FONT_SANS = '"Inter Variable", ui-sans-serif, system-ui, sans-serif'
export const FONT_MONO = '"Geist Mono Variable", ui-monospace, monospace'
const INK = "#0c0a09"

/** Two-tone dashed outline (white under ink) so selections read on any screenshot. */
function strokeMarquee(c: CanvasRenderingContext2D, r: Rect, alpha = 1) {
  c.save()
  c.globalAlpha = alpha
  c.lineWidth = 2
  c.strokeStyle = "#ffffff"
  c.strokeRect(r.x, r.y, r.w, r.h)
  c.setLineDash([space(1), HALF_STEP])
  c.strokeStyle = INK
  c.strokeRect(r.x, r.y, r.w, r.h)
  c.restore()
}

/* ——— Geometry helpers ——— */

export function normalizeRect(x0: number, y0: number, x1: number, y1: number): Rect {
  return {
    x: Math.min(x0, x1),
    y: Math.min(y0, y1),
    w: Math.abs(x1 - x0),
    h: Math.abs(y1 - y0),
  }
}

function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}

function hexWithAlpha(hex: string, alpha: number): string {
  let h = hex.replace(/^#/, "")
  if (h.length === 3) h = [...h].map((ch) => ch + ch).join("")
  const n = parseInt(h, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

function clearShadow(c: CanvasRenderingContext2D) {
  c.shadowColor = "transparent"
  c.shadowBlur = 0
  c.shadowOffsetX = 0
  c.shadowOffsetY = 0
}

/* ——— Mockup ——— */

export function clampBorderWidth(raw: number): number {
  return Math.max(0, Math.min(BORDER_WIDTH_MAX, Number.isFinite(raw) ? raw : 2))
}

/** Mockup values are in UI px; `s` (canvas px per UI px) keeps them proportional on Retina captures. */
export function computeMockupLayout(m: MockupState, shotW: number, shotH: number, s = 1) {
  const bw = m.device === "border" ? clampBorderWidth(m.borderWidth) * s : 0
  const pad = m.padding * s + bw
  const bar = m.device === "browser" ? MOCKUP_BAR_H * s : 0
  return {
    totalW: shotW + pad * 2,
    totalH: shotH + pad * 2 + bar,
    originX: pad,
    originY: pad + bar,
  }
}

function fillBackground(c: CanvasRenderingContext2D, w: number, h: number, bg: string) {
  const wp = wallpaperById(bg)
  if (!wp) {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    return
  }
  c.fillStyle = wp.base
  c.fillRect(0, 0, w, h)
  // Same geometry as CSS radial-gradient(circle at x y, color 0%, transparent r%),
  // where % is of the distance from the centre to the farthest corner.
  for (const [fx, fy, fr, color] of wp.blobs) {
    const x = fx * w
    const y = fy * h
    const far = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y))
    const g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, far * fr))
    g.addColorStop(0, color)
    g.addColorStop(1, hexWithAlpha(color, 0))
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
}

function applyShadow(c: CanvasRenderingContext2D, type: Shadow, s = 1) {
  clearShadow(c)
  const presets: Record<Shadow, [string, number, number] | null> = {
    none: null,
    soft: ["rgba(0,0,0,0.08)", space(4), space(1)],
    medium: ["rgba(0,0,0,0.16)", space(6), space(2)],
    hard: ["rgba(0,0,0,0.35)", space(8), space(3)],
  }
  const p = presets[type]
  if (!p) return
  c.shadowColor = p[0]
  c.shadowBlur = p[1] * s
  c.shadowOffsetY = p[2] * s
}

function drawBrowserFrame(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  shotH: number,
  r: number,
  s = 1
) {
  const bar = MOCKUP_BAR_H * s
  const corner = r > 0 ? r : space(1) * s

  c.fillStyle = "#ffffff"
  roundRectPath(c, x, y, w, shotH + bar, corner)
  c.fill()
  clearShadow(c)

  c.fillStyle = "#f2f2f2"
  roundRectPath(c, x, y, w, bar, [corner, corner, 0, 0])
  c.fill()

  c.strokeStyle = "rgba(0,0,0,0.06)"
  c.lineWidth = s
  c.beginPath()
  c.moveTo(x, y + bar)
  c.lineTo(x + w, y + bar)
  c.stroke()

  // Traffic lights: 12px dots, 8px apart, inset 16px (UI px).
  const dot = 12 * s
  ;["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x + space(2) * s + dot / 2 + i * (dot + space(1) * s), y + bar / 2, dot / 2, 0, Math.PI * 2)
    c.fill()
  })

  const pillW = Math.min(space(26) * s, w * 0.5)
  const pillH = space(3) * s
  c.fillStyle = "#e4e4e4"
  roundRectPath(c, x + w / 2 - pillW / 2, y + bar / 2 - pillH / 2, pillW, pillH, pillH / 2)
  c.fill()

  c.fillStyle = "#999999"
  c.font = `${12 * s}px ${FONT_SANS}`
  c.textAlign = "center"
  c.textBaseline = "middle"
  c.fillText("snappd.app", x + w / 2, y + bar / 2)
  c.textAlign = "start"
  c.textBaseline = "alphabetic"
}

function drawBorderFrame(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  borderWidth: number,
  s = 1
) {
  const bw = clampBorderWidth(borderWidth) * s
  c.fillStyle = "#ffffff"
  roundRectPath(c, x - bw, y - bw, w + bw * 2, h + bw * 2, r > 0 ? r + bw : 0)
  c.fill()
  clearShadow(c)
  if (bw <= 0) return
  c.strokeStyle = "rgba(0,0,0,0.85)"
  c.lineWidth = bw
  c.lineJoin = "round"
  roundRectPath(c, x - bw / 2, y - bw / 2, w + bw, h + bw, r > 0 ? r + bw / 2 : 0)
  c.stroke()
}

/** Margin colour around a plain screenshot, where cards that don't fit inside go. */
export const MARGIN_FILL = "#ffffff"

/**
 * Builds the base layer: the raw screenshot, or the screenshot composited into its
 * mockup, plus any margin the note cards need. With a mockup the background runs
 * under the margin too, so it reads as extra padding.
 */
export function composeBase(shot: HTMLImageElement, m: MockupState, margin: Margin = NO_MARGIN): BaseLayer {
  const shotW = shot.naturalWidth
  const shotH = shot.naturalHeight
  const { left: ml, top: mt, right: mr, bottom: mb } = margin
  if (!m.enabled) {
    if (ml + mt + mr + mb === 0) {
      return { source: shot, width: shotW, height: shotH, originX: 0, originY: 0, margin }
    }
    const out = document.createElement("canvas")
    out.width = shotW + ml + mr
    out.height = shotH + mt + mb
    const c = out.getContext("2d")!
    c.fillStyle = MARGIN_FILL
    c.fillRect(0, 0, out.width, out.height)
    c.drawImage(shot, ml, mt)
    return { source: out, width: out.width, height: out.height, originX: ml, originY: mt, margin }
  }
  const s = uiScaleFor(shotW)
  const radius = m.radius * s
  const layout = computeMockupLayout(m, shotW, shotH, s)
  const totalW = layout.totalW + ml + mr
  const totalH = layout.totalH + mt + mb
  const originX = layout.originX + ml
  const originY = layout.originY + mt
  const out = document.createElement("canvas")
  out.width = totalW
  out.height = totalH
  const c = out.getContext("2d")!
  fillBackground(c, totalW, totalH, m.background)

  applyShadow(c, m.shadow, s)
  if (m.device === "browser") {
    drawBrowserFrame(c, originX, originY - MOCKUP_BAR_H * s, shotW, shotH, radius, s)
  } else if (m.device === "border") {
    drawBorderFrame(c, originX, originY, shotW, shotH, radius, m.borderWidth, s)
  } else if (m.shadow !== "none") {
    // Shadow-casting backing rect for the bare screenshot.
    c.fillStyle = "#ffffff"
    roundRectPath(c, originX, originY, shotW, shotH, radius)
    c.fill()
  }
  clearShadow(c)

  c.save()
  if (m.device === "browser") {
    const r = radius > 0 ? radius : space(1) * s
    roundRectPath(c, originX, originY, shotW, shotH, [0, 0, r, r])
  } else {
    roundRectPath(c, originX, originY, shotW, shotH, radius)
  }
  c.clip()
  c.drawImage(shot, originX, originY)
  c.restore()

  return { source: out, width: totalW, height: totalH, originX, originY, margin }
}

/* ——— Scene ——— */

/**
 * Highlighted area. The outline sits just outside the area so it never hides what
 * was highlighted; tiny areas get a solid outline (a dash pattern can't read there).
 */
function drawAnnotationRect(c: CanvasRenderingContext2D, rect: Rect, color: string, s = 1, emphasis = false) {
  const lw = 2 * s
  const tiny = Math.min(rect.w, rect.h) < space(2) * s
  c.save()
  const o = inflateRect(rect, lw / 2)
  const radius = Math.min(ANNOTATE_RECT_RADIUS * s, o.w / 2, o.h / 2)
  // Fill follows the outline's inner curve so its corners don't poke past it.
  roundRectPath(c, rect.x, rect.y, rect.w, rect.h, Math.max(0, Math.min(radius - lw / 2, rect.w / 2, rect.h / 2)))
  c.fillStyle = hexWithAlpha(color, emphasis ? 0.2 : 0.12)
  c.fill()
  roundRectPath(c, o.x, o.y, o.w, o.h, radius)
  c.strokeStyle = color
  c.lineWidth = lw
  if (!tiny) c.setLineDash([space(1) * s, HALF_STEP * s])
  c.stroke()
  c.restore()
}

const inflateRect = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 })

export type HandleMode = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e"

/**
 * Resize handles for a selected area (screenshot px). Small areas only get corner
 * handles, pushed just outside the area, so the inside stays free for moving.
 */
export function areaHandles(r: Rect, s: number): [HandleMode, number, number][] {
  const size = ANNOTATE_HANDLE_SIZE * s
  const small = r.w < size * 4 || r.h < size * 4
  const d = small ? size / 2 : 0
  const corners: [HandleMode, number, number][] = [
    ["nw", r.x - d, r.y - d],
    ["ne", r.x + r.w + d, r.y - d],
    ["sw", r.x - d, r.y + r.h + d],
    ["se", r.x + r.w + d, r.y + r.h + d],
  ]
  if (small) return corners
  return [
    ...corners,
    ["n", r.x + r.w / 2, r.y],
    ["s", r.x + r.w / 2, r.y + r.h],
    ["w", r.x, r.y + r.h / 2],
    ["e", r.x + r.w, r.y + r.h / 2],
  ]
}

function drawAreaHandles(c: CanvasRenderingContext2D, r: Rect, ox: number, oy: number, s: number) {
  const size = ANNOTATE_HANDLE_SIZE * s
  c.save()
  c.fillStyle = "#ffffff"
  c.strokeStyle = INK
  c.lineWidth = Math.max(1, s)
  for (const [, hx, hy] of areaHandles(r, s)) {
    c.fillRect(hx + ox - size / 2, hy + oy - size / 2, size, size)
    c.strokeRect(hx + ox - size / 2, hy + oy - size / 2, size, size)
  }
  c.restore()
}

/** Pin centre in screenshot px: stored for a point, next to its card for an area. */
export function pinOf(a: Annotation, p: CardPlacement | undefined, ring: number): { x: number; y: number } {
  if (!a.rect) return { x: a.pinX, y: a.pinY }
  if (p) return { x: p.pinX, y: p.pinY }
  return { x: a.rect.x + a.rect.w + ring, y: a.rect.y + a.rect.h / 2 }
}

/** `s` is canvas px per UI px, so pins keep the same size relative to the screenshot. */
function drawPin(c: CanvasRenderingContext2D, x: number, y: number, label: string, color: string, s = 1) {
  c.save()
  c.shadowBlur = 12 * s
  c.shadowColor = "rgba(0,0,0,0.35)"
  c.beginPath()
  c.arc(x, y, PIN_RING_R * s, 0, Math.PI * 2)
  c.fillStyle = "#ffffff"
  c.fill()
  clearShadow(c)
  c.beginPath()
  c.arc(x, y, PIN_R * s, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
  c.font = `700 ${12 * s}px ${FONT_SANS}`
  c.textAlign = "center"
  c.textBaseline = "middle"
  c.fillStyle = "#ffffff"
  c.fillText(label, x, y + 0.5 * s)
  c.restore()
}

function applyBlur(c: CanvasRenderingContext2D, source: HTMLCanvasElement, r: Rect, intensity: number) {
  if (r.w < 1 || r.h < 1) return
  c.save()
  c.beginPath()
  c.rect(r.x, r.y, r.w, r.h)
  c.clip()
  c.filter = `blur(${intensity}px)`
  c.drawImage(source, 0, 0)
  c.restore()
}

function drawBlurChrome(c: CanvasRenderingContext2D, r: Rect, active: boolean) {
  strokeMarquee(c, r, active ? 1 : 0.6)
  c.save()
  c.strokeStyle = INK
  c.lineWidth = 2
  if (active) {
    const s = BLUR_HANDLE_SIZE
    c.fillStyle = "#ffffff"
    for (const [hx, hy] of blurHandlePoints(r)) {
      c.fillRect(hx - s / 2, hy - s / 2, s, s)
      c.strokeRect(hx - s / 2, hy - s / 2, s, s)
    }
  }
  c.restore()
}

export function blurHandlePoints(r: Rect): [number, number][] {
  return [
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x, r.y + r.h],
    [r.x + r.w, r.y + r.h],
    [r.x + r.w / 2, r.y],
    [r.x + r.w / 2, r.y + r.h],
    [r.x, r.y + r.h / 2],
    [r.x + r.w, r.y + r.h / 2],
  ]
}

const shift = (r: Rect, ox: number, oy: number): Rect => ({ ...r, x: r.x + ox, y: r.y + oy })

interface SceneOptions {
  base: BaseLayer
  doc: DocState
  /** Editor-only overlays; omitted for export. */
  chrome?: {
    draft: Draft | null
    activeBlurIds: (number | null)[]
    /** Outline every blur region (only while the Blur tool is active). */
    showBlurOutlines: boolean
    /** The annotation being edited: its area gets resize handles. */
    selectedId: number | null
    /** The area under the pointer, drawn a little stronger. */
    hoveredId: number | null
  }
  /** Where each card and area pin sits. */
  placements: Record<number, CardPlacement>
  /** Canvas px per UI px for pins (see `uiScaleFor`). */
  uiScale?: number
}

/** Base + highlight rects + blur + (editor chrome) + pins. */
export function drawScene(canvas: HTMLCanvasElement, opts: SceneOptions) {
  const { base, doc, chrome, placements, uiScale = 1 } = opts
  const c = canvas.getContext("2d")!
  const ox = base.originX
  const oy = base.originY

  c.clearRect(0, 0, canvas.width, canvas.height)
  c.drawImage(base.source, 0, 0, base.width, base.height)

  for (const b of doc.blurRegions) applyBlur(c, canvas, shift(b, ox, oy), doc.blurIntensity)
  // Largest first, so a small area inside a big one stays visible on top.
  const areas = doc.annotations.filter((a) => a.rect).sort((p, q) => q.rect!.w * q.rect!.h - p.rect!.w * p.rect!.h)
  for (const a of areas) {
    const emphasis = chrome != null && (chrome.hoveredId === a.id || chrome.selectedId === a.id)
    drawAnnotationRect(c, shift(a.rect!, ox, oy), categoryColor(a.category), uiScale, emphasis)
  }

  if (chrome) {
    const d = chrome.draft
    if (d?.kind === "annotate") drawAnnotationRect(c, shift(d.rect, ox, oy), categoryColor("UI"), uiScale)
    if (d?.kind === "blur") strokeMarquee(c, shift(d.rect, ox, oy))
    if (chrome.showBlurOutlines) {
      for (const b of doc.blurRegions) {
        drawBlurChrome(c, shift(b, ox, oy), chrome.activeBlurIds.includes(b.id))
      }
    }
  }

  const ring = PIN_RING_R * uiScale
  for (const a of doc.annotations) {
    const pin = pinOf(a, placements[a.id], ring)
    drawPin(c, pin.x + ox, pin.y + oy, String(a.id), categoryColor(a.category), uiScale)
  }

  const selected = chrome && doc.annotations.find((a) => a.id === chrome.selectedId)
  if (selected?.rect) drawAreaHandles(c, selected.rect, ox, oy, uiScale)
}

/**
 * Canvas px per UI px for annotation chrome (pins, cards). Tied to the screenshot,
 * not the zoom, so exports look the same at any zoom or window size. A 2560px-wide
 * Retina capture of a 1280px page gets 2, so notes read at their natural size.
 */
export function uiScaleFor(shotWidth: number): number {
  return Math.max(1, shotWidth / 1280)
}

/* ——— Export ——— */

export interface CardRect {
  left: number
  top: number
  width: number
  height: number
}

export function connectorEnd(
  side: CardPlacement["side"],
  pinX: number,
  pinY: number,
  r: CardRect
): { x: number; y: number } {
  const clampY = Math.max(r.top, Math.min(r.top + r.height, pinY))
  const clampX = Math.max(r.left, Math.min(r.left + r.width, pinX))
  if (side === "right") return { x: r.left, y: clampY }
  if (side === "left") return { x: r.left + r.width, y: clampY }
  if (side === "bottom") return { x: clampX, y: r.top }
  return { x: clampX, y: r.top + r.height }
}

/** Where a connector leaves the pin: on its white ring, facing the card. */
export function connectorStart(pinX: number, pinY: number, end: { x: number; y: number }, s = 1) {
  const ring = PIN_RING_R * s
  const d = Math.hypot(end.x - pinX, end.y - pinY)
  if (d <= ring) return { x: pinX, y: pinY }
  return { x: pinX + ((end.x - pinX) / d) * ring, y: pinY + ((end.y - pinY) / d) * ring }
}

/** Canvas text measures a hair wider than the DOM; allow 2% so a line that fits on screen fits in the export. */
const WRAP_TOLERANCE = 1.02

function wrapLines(c: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  maxWidth *= WRAP_TOLERANCE
  const lines: string[] = []
  for (const paragraph of text.split("\n")) {
    let line = ""
    for (const word of paragraph.split(" ")) {
      const test = line ? `${line} ${word}` : word
      if (line && c.measureText(test).width > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = test
      }
    }
    lines.push(line)
  }
  return lines
}

/** Card metrics in CSS px; multiplied by `scale` (canvas px per CSS px). Mirrors AnnotationCard. */
const CARD = { pad: space(2), radius: space(2), badgeH: space(3), badgePadX: space(1), gap: space(1), font: 14, lineH: 20, badgeFont: 12 }
/** Property chips: h-6, px-2, gap-1 inside and between, text-xs, 12px swatch. */
const CHIP = { h: space(3), padX: space(1), gap: HALF_STEP, font: 12, swatch: 12 }

export interface CardProperty {
  key: "size" | "color"
  label: string
  value: string
  swatch?: string
}

/** The measurements a card shows, in order (mirrors Figma's annotation properties). */
export function cardProperties(a: Annotation): CardProperty[] {
  const out: CardProperty[] = []
  if (a.showSize && a.rect) {
    out.push({ key: "size", label: "Size", value: `${Math.round(a.rect.w)} × ${Math.round(a.rect.h)}` })
  }
  if (a.color) out.push({ key: "color", label: "Color", value: a.color.toUpperCase(), swatch: a.color })
  return out
}

interface ChipBox {
  prop: CardProperty
  x: number
  y: number
  w: number
}

/** Lays chips out left to right, wrapping like `flex-wrap gap-1`. Offsets from the row start. */
function layoutChips(c: CanvasRenderingContext2D, props: CardProperty[], maxWidth: number, s: number) {
  const boxes: ChipBox[] = []
  let x = 0
  let y = 0
  for (const prop of props) {
    c.font = `500 ${CHIP.font * s}px ${FONT_SANS}`
    const lw = c.measureText(prop.label).width
    c.font = `400 ${CHIP.font * s}px ${FONT_MONO}`
    const vw = c.measureText(prop.value).width
    const w = (CHIP.padX * 2 + CHIP.gap + (prop.swatch ? CHIP.swatch + CHIP.gap : 0)) * s + lw + vw
    if (x > 0 && x + w > maxWidth * WRAP_TOLERANCE) {
      x = 0
      y += (CHIP.h + CHIP.gap) * s
    }
    boxes.push({ prop, x, y, w: Math.min(w, maxWidth) })
    x += w + CHIP.gap * s
  }
  const height = boxes.length ? y + CHIP.h * s : 0
  return { boxes, height }
}

function measureCardHeight(c: CanvasRenderingContext2D, a: Annotation, width: number, s: number) {
  c.save()
  const inner = width - CARD.pad * 2 * s
  let h = (CARD.pad * 2 + CARD.badgeH) * s
  if (a.text.trim()) {
    c.font = `400 ${CARD.font * s}px ${FONT_SANS}`
    h += (CARD.gap + wrapLines(c, a.text, inner).length * CARD.lineH) * s
  }
  const chips = layoutChips(c, cardProperties(a), inner, s)
  if (chips.boxes.length) h += CARD.gap * s + chips.height
  c.restore()
  return h
}

function drawCard(c: CanvasRenderingContext2D, a: Annotation, r: CardRect, s: number) {
  const color = categoryColor(a.category)
  c.save()
  c.shadowColor = "rgba(0,0,0,0.1)"
  c.shadowBlur = space(2) * s
  c.shadowOffsetY = HALF_STEP * s
  c.fillStyle = "#ffffff"
  roundRectPath(c, r.left, r.top, r.width, r.height, Math.min(CARD.radius * s, r.width / 2, r.height / 2))
  c.fill()
  clearShadow(c)
  c.strokeStyle = "rgba(0,0,0,0.08)"
  c.lineWidth = Math.max(1, s)
  c.stroke()

  // Category badge (pill)
  const label = categoryLabel(a.category)
  c.font = `500 ${CARD.badgeFont * s}px ${FONT_SANS}`
  const inner = r.width - CARD.pad * 2 * s
  const bh = CARD.badgeH * s
  const bw = Math.min(c.measureText(label).width + CARD.badgePadX * 2 * s, inner)
  const bx = r.left + CARD.pad * s
  const by = r.top + CARD.pad * s
  c.fillStyle = color
  roundRectPath(c, bx, by, bw, bh, bh / 2)
  c.fill()
  c.fillStyle = "#ffffff"
  c.textBaseline = "middle"
  c.fillText(label, bx + CARD.badgePadX * s, by + bh / 2)

  // Body
  let y = by + bh
  if (a.text.trim()) {
    c.fillStyle = "#171717"
    c.font = `400 ${CARD.font * s}px ${FONT_SANS}`
    c.textBaseline = "top"
    const lines = wrapLines(c, a.text, inner)
    const textTop = y + CARD.gap * s
    const leading = ((CARD.lineH - CARD.font) / 2) * s
    lines.forEach((line, i) => c.fillText(line, bx, textTop + i * CARD.lineH * s + leading))
    y = textTop + lines.length * CARD.lineH * s
  }

  // Property chips
  const chips = layoutChips(c, cardProperties(a), inner, s)
  const rowTop = y + CARD.gap * s
  for (const { prop, x, y: cy, w } of chips.boxes) {
    const left = bx + x
    const top = rowTop + cy
    const mid = top + (CHIP.h * s) / 2
    c.fillStyle = "#f5f3f1"
    roundRectPath(c, left, top, w, CHIP.h * s, (CHIP.h * s) / 2)
    c.fill()
    let tx = left + CHIP.padX * s
    if (prop.swatch) {
      c.beginPath()
      c.arc(tx + (CHIP.swatch * s) / 2, mid, (CHIP.swatch * s) / 2, 0, Math.PI * 2)
      c.fillStyle = prop.swatch
      c.fill()
      c.strokeStyle = "rgba(0,0,0,0.12)"
      c.lineWidth = Math.max(1, s)
      c.stroke()
      tx += (CHIP.swatch + CHIP.gap) * s
    }
    c.textBaseline = "middle"
    c.font = `500 ${CHIP.font * s}px ${FONT_SANS}`
    c.fillStyle = "#777169"
    c.fillText(prop.label, tx, mid)
    tx += c.measureText(prop.label).width + CHIP.gap * s
    c.font = `400 ${CHIP.font * s}px ${FONT_MONO}`
    c.fillStyle = "#171717"
    c.fillText(prop.value, tx, mid)
  }
  c.restore()
}

function drawConnector(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, s: number) {
  c.save()
  c.strokeStyle = color
  c.lineWidth = 1.5 * s
  c.setLineDash([HALF_STEP * s, HALF_STEP * s])
  c.lineCap = "round"
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.stroke()
  c.restore()
}

/** True when a note has something to show: text or a property. */
export function hasContent(a: Annotation): boolean {
  return a.text.trim().length > 0 || cardProperties(a).length > 0
}

/**
 * Flattened PNG: scene + connectors + simplified cards.
 * `cardRects` are in canvas px; `scale` is canvas px per UI px (see `uiScaleFor`).
 */
export function buildExportCanvas(
  base: BaseLayer,
  doc: DocState,
  placements: Record<number, CardPlacement>,
  cardRects: Record<number, CardRect>,
  scale: number
): HTMLCanvasElement {
  const out = document.createElement("canvas")
  out.width = base.width
  out.height = base.height
  const annotations = doc.annotations.filter((a) => a.saved && hasContent(a))
  drawScene(out, { base, doc: { ...doc, annotations }, placements, uiScale: scale })
  const c = out.getContext("2d")!
  const ring = PIN_RING_R * scale
  for (const a of annotations) {
    const r0 = cardRects[a.id]
    const p = placements[a.id]
    if (!r0 || !p) continue
    const r = { ...r0, height: Math.max(r0.height, measureCardHeight(c, a, r0.width, scale)) }
    const pin = pinOf(a, p, ring)
    const pinX = pin.x + base.originX
    const pinY = pin.y + base.originY
    const end = connectorEnd(p.side, pinX, pinY, r)
    const start = connectorStart(pinX, pinY, end, scale)
    drawConnector(c, start.x, start.y, end.x, end.y, categoryColor(a.category), scale)
    drawCard(c, a, r, scale)
  }
  // Pins on top of connectors and cards.
  for (const a of annotations) {
    const pin = pinOf(a, placements[a.id], ring)
    drawPin(c, pin.x + base.originX, pin.y + base.originY, String(a.id), categoryColor(a.category), scale)
  }
  return out
}
