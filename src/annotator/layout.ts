/** Smart annotation-card placement: right → left → bottom → top, 8px gap, no overlaps. */
import type { CardRect } from "./render"
import type { CardPlacement, CardSide } from "./types"

function overlaps(a: CardRect, b: CardRect, pad: number) {
  return !(
    a.left + a.width + pad <= b.left ||
    b.left + b.width + pad <= a.left ||
    a.top + a.height + pad <= b.top ||
    b.top + b.height + pad <= a.top
  )
}

interface PlaceInput {
  /** Pin position on the canvas (canvas px). */
  pinX: number
  pinY: number
  /** Card size (canvas px). */
  width: number
  height: number
  canvasW: number
  canvasH: number
  /** Distance from pin centre to the card (canvas px). */
  pinGap: number
  /** Edge margin and min distance between cards (canvas px). */
  gap: number
  others: CardRect[]
}

export function placeCard(p: PlaceInput): CardPlacement {
  const { pinX, pinY, width: w, height: h, canvasW, canvasH, pinGap, gap, others } = p
  const candidates: Record<CardSide, [number, number]> = {
    right: [pinGap, -h / 2],
    left: [-(w + pinGap), -h / 2],
    bottom: [-w / 2, pinGap],
    top: [-w / 2, -(h + pinGap)],
  }

  const fits = (left: number, top: number) => {
    if (left < gap || top < gap || left + w > canvasW - gap || top + h > canvasH - gap) return false
    const mine = { left, top, width: w, height: h }
    return others.every((o) => !overlaps(mine, o, gap))
  }

  for (const side of ["right", "left", "bottom", "top"] as CardSide[]) {
    const [dx, dy] = candidates[side]
    if (fits(pinX + dx, pinY + dy)) return { side, dx, dy }
  }

  // Nothing fits cleanly: clamp to the right side and nudge down past overlaps.
  const [dx, dy] = candidates.right
  const left = Math.max(gap, Math.min(pinX + dx, canvasW - w - gap))
  let top = Math.max(gap, Math.min(pinY + dy, canvasH - h - gap))
  for (let i = 0; i < 12; i++) {
    const mine = { left, top, width: w, height: h }
    const hit = others.find((o) => overlaps(mine, o, gap))
    if (!hit) break
    top = Math.min(hit.top + hit.height + gap, canvasH - h - gap)
  }
  return { side: "right", dx: left - pinX, dy: top - pinY }
}
