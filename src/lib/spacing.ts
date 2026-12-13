/**
 * Snappd 8pt spacing scale for JS/canvas layout code.
 * In markup, use Tailwind steps instead (1 = 4px, 2 = 8px, 4 = 16px …).
 *
 *   space(1) = 8   space(2) = 16   space(3) = 24   space(5) = 40 …
 *   HALF_STEP = 4  (tight spots only: icon ↔ label, hairline offsets)
 */
export const GRID = 8
export const HALF_STEP = 4

export const space = (steps: number) => steps * GRID
