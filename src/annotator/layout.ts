/**
 * Smart annotation-card placement. Everything here is in screenshot px.
 *
 * Each card goes beside its anchor (a pin, or an area) on one of four sides. For
 * every side the card slides along the anchor to dodge other cards, areas and pins,
 * and each candidate is scored in tiers:
 *
 *   1. covers nothing (no other card, area or pin)
 *   2. stays inside the canvas (no margin needed)
 *   3. sits close to where it naturally belongs, on the preferred side
 *
 * A card that can't sit inside the canvas without covering something moves fully
 * out into a margin; `marginFor` then says how much room the canvas needs.
 * Cards are placed in id order, so editing a note never moves older ones.
 */
import type { CardPlacement, CardSide, Margin, Rect } from "./types"

export interface PlaceItem {
  id: number
  /** The area, or the pin as a 0×0 rect. */
  anchor: Rect
  isArea: boolean
  /** Card size. */
  w: number
  h: number
  /** Side the user chose, or null for automatic. */
  side: CardSide | null
  /** Side used last time, so a card doesn't flip while its text changes. */
  prevSide?: CardSide
}

export interface PlaceGeometry {
  /** Where cards may sit without a margin: the screenshot, or the whole mockup. */
  bounds: Rect
  /** Pin ring radius. */
  ring: number
  /** Gap between a card and its pin, and between cards and edges. */
  gap: number
}

const SIDES: CardSide[] = ["right", "left", "bottom", "top"]
/** Horizontal connectors read best; right first, like most annotation tools. */
const SIDE_BIAS: Record<CardSide, number> = { right: 0, left: 4, bottom: 8, top: 12 }
const OVERLAP_TIER = 1e9
const MARGIN_TIER = 1e6
/** A connector running across another card: worse than sliding, better than a margin. */
const CROSSING_COST = 1e4

const inflate = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 })

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** How far (px, summed over edges) a rect pokes out of the inset bounds. */
function overflow(r: Rect, b: Rect, gap: number): number {
  return (
    Math.max(0, b.x + gap - r.x) +
    Math.max(0, b.y + gap - r.y) +
    Math.max(0, r.x + r.w - (b.x + b.w - gap)) +
    Math.max(0, r.y + r.h - (b.y + b.h - gap))
  )
}

/** True when the segment p→q passes through rect r (Liang–Barsky clip). */
function segmentHits(px: number, py: number, qx: number, qy: number, r: Rect): boolean {
  const dx = qx - px
  const dy = qy - py
  let t0 = 0
  let t1 = 1
  const edges: [number, number][] = [
    [-dx, px - r.x],
    [dx, r.x + r.w - px],
    [-dy, py - r.y],
    [dy, r.y + r.h - py],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return false
  }
  return t1 - t0 > 1e-6
}

/** Nearest point on a card's facing edge to its pin, where the connector ends. */
function connectorEndOn(side: CardSide, pin: { x: number; y: number }, card: Rect) {
  const cx = Math.max(card.x, Math.min(card.x + card.w, pin.x))
  const cy = Math.max(card.y, Math.min(card.y + card.h, pin.y))
  if (side === "right") return { x: card.x, y: cy }
  if (side === "left") return { x: card.x + card.w, y: cy }
  if (side === "bottom") return { x: cx, y: card.y }
  return { x: cx, y: card.y + card.h }
}

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? lo : Math.max(lo, Math.min(hi, v)))

/** Pin rect (the white ring's bounding box). */
export function pinBox(x: number, y: number, ring: number): Rect {
  return { x: x - ring, y: y - ring, w: ring * 2, h: ring * 2 }
}

/**
 * Where an area's pin sits for a card on `side`: just outside the area (so it never
 * covers what was highlighted), slid along the edge towards the card's centre.
 */
export function areaPin(area: Rect, side: CardSide, card: Rect, ring: number) {
  const cx = clamp(card.x + card.w / 2, area.x, area.x + area.w)
  const cy = clamp(card.y + card.h / 2, area.y, area.y + area.h)
  switch (side) {
    case "right":
      return { x: area.x + area.w + ring, y: cy }
    case "left":
      return { x: area.x - ring, y: cy }
    case "bottom":
      return { x: cx, y: area.y + area.h + ring }
    case "top":
      return { x: cx, y: area.y - ring }
  }
}

interface Candidate {
  cost: number
  placement: CardPlacement
}

function placeOne(item: PlaceItem, obstacles: Rect[], cards: Rect[], geo: PlaceGeometry): CardPlacement {
  const { anchor: A, w, h, isArea } = item
  const { bounds: B, ring: R, gap: g } = geo
  // Anchor edge → card: an area's pin sits outside the area, a point's pin on it.
  const reach = (isArea ? R * 2 : R) + g
  const sides = item.side ? [item.side] : SIDES
  let best: Candidate | null = null

  for (const side of sides) {
    const horizontal = side === "right" || side === "left"

    // Main axis: right beside the anchor…
    let main =
      side === "right" ? A.x + A.w + reach
      : side === "left" ? A.x - reach - w
      : side === "bottom" ? A.y + A.h + reach
      : A.y - reach - h
    const natural = main
    // …unless that crosses the canvas edge: then move it fully out, into the margin.
    if (side === "right" && main + w > B.x + B.w - g) main = Math.max(main, B.x + B.w + g)
    if (side === "left" && main < B.x + g) main = Math.min(main, B.x - g - w)
    if (side === "bottom" && main + h > B.y + B.h - g) main = Math.max(main, B.y + B.h + g)
    if (side === "top" && main < B.y + g) main = Math.min(main, B.y - g - h)

    // Cross axis: centred on the anchor, then slid past whatever is in the way.
    const len = horizontal ? h : w
    const ideal = (horizontal ? A.y + A.h / 2 : A.x + A.w / 2) - len / 2
    const lo = (horizontal ? B.y : B.x) + g
    const hi = (horizontal ? B.y + B.h : B.x + B.w) - g - len
    const cross = new Set([ideal, clamp(ideal, lo, hi)])
    for (const o of obstacles) {
      const start = horizontal ? o.y : o.x
      const end = start + (horizontal ? o.h : o.w)
      for (const c of [start - len, end]) {
        cross.add(c)
        cross.add(clamp(c, lo, hi))
      }
    }

    for (const c of cross) {
      const card: Rect = horizontal ? { x: main, y: c, w, h } : { x: c, y: main, w, h }
      const pin = isArea ? areaPin(A, side, card, R) : { x: A.x, y: A.y }
      const own = pinBox(pin.x, pin.y, R)
      let covered = 0
      for (const o of obstacles) covered += overlapArea(card, o) + overlapArea(own, o)
      const out = overflow(card, B, g)
      const end = connectorEndOn(side, pin, card)
      let crossings = 0
      for (const o of cards) if (segmentHits(pin.x, pin.y, end.x, end.y, o)) crossings++
      const cost =
        (covered > 0 ? OVERLAP_TIER + covered : 0) +
        crossings * CROSSING_COST +
        (out > 0 ? MARGIN_TIER + out * 4 : 0) +
        Math.abs(c - ideal) +
        Math.abs(main - natural) +
        SIDE_BIAS[side] -
        (item.prevSide === side ? SIDE_BIAS.top + 1 : 0)
      if (!best || cost < best.cost) {
        best = { cost, placement: { side, x: card.x, y: card.y, pinX: pin.x, pinY: pin.y } }
      }
    }
  }
  return best!.placement
}

/** Places every card in order; each avoids the cards before it and every area and pin. */
export function placeAll(items: PlaceItem[], geo: PlaceGeometry): Record<number, CardPlacement> {
  const { ring: R, gap: g } = geo
  const out: Record<number, CardPlacement> = {}
  const placedCards: Rect[] = []
  const placedPins: Rect[] = []

  for (const item of items) {
    const obstacles: Rect[] = [...placedCards, ...placedPins]
    for (const other of items) {
      if (other.id === item.id) continue
      if (other.isArea) obstacles.push(inflate(other.anchor, g))
      else obstacles.push(inflate(pinBox(other.anchor.x, other.anchor.y, R), g))
    }
    const p = placeOne(item, obstacles, placedCards, geo)
    out[item.id] = p
    placedCards.push(inflate({ x: p.x, y: p.y, w: item.w, h: item.h }, g))
    if (item.isArea) placedPins.push(inflate(pinBox(p.pinX, p.pinY, R), g / 2))
  }
  return out
}

export const NO_MARGIN: Margin = { left: 0, top: 0, right: 0, bottom: 0 }

/**
 * Room the canvas needs around `bounds` so every card (and pin) is fully visible,
 * rounded up to `step` so the canvas doesn't resize on every keystroke.
 */
export function marginFor(
  rects: Rect[],
  bounds: Rect,
  gap: number,
  step: number
): Margin {
  let left = 0
  let top = 0
  let right = 0
  let bottom = 0
  for (const r of rects) {
    left = Math.max(left, bounds.x - r.x + gap)
    top = Math.max(top, bounds.y - r.y + gap)
    right = Math.max(right, r.x + r.w - (bounds.x + bounds.w) + gap)
    bottom = Math.max(bottom, r.y + r.h - (bounds.y + bounds.h) + gap)
  }
  const snap = (n: number) => (n > 0.5 ? Math.ceil(n / step) * step : 0)
  return { left: snap(left), top: snap(top), right: snap(right), bottom: snap(bottom) }
}

export function sameMargin(a: Margin, b: Margin) {
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom
}

/** Which side of the anchor a dragged card is nearest to (for snapping). */
export function sideToward(anchor: Rect, x: number, y: number, ring: number): CardSide {
  const cx = anchor.x + anchor.w / 2
  const cy = anchor.y + anchor.h / 2
  const nx = (x - cx) / (anchor.w / 2 + ring * 2)
  const ny = (y - cy) / (anchor.h / 2 + ring * 2)
  if (Math.abs(nx) >= Math.abs(ny)) return nx >= 0 ? "right" : "left"
  return ny >= 0 ? "bottom" : "top"
}
