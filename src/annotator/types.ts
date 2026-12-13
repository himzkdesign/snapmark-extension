export type Tool = "hand" | "annotate" | "blur" | "measure" | "mockup"

export type Category = "" | "UI" | "Copy" | "Bug" | "Question"

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Annotation pins, highlight rects and blur regions are stored in *screenshot*
 * space (0,0 = top-left of the captured image). The mockup frame and the card
 * margin only shift where the screenshot sits on the canvas, so document
 * coordinates never change when they do.
 *
 * An annotation is either a pin (a point, `rect` null) or an area. An area's pin
 * is not stored: it sits just outside the area, on the side facing its card.
 */
export interface Annotation {
  id: number
  /** The pin, for point annotations. For areas, the area's centre (unused). */
  pinX: number
  pinY: number
  category: Category
  text: string
  saved: boolean
  rect: Rect | null
  /** Side the user dragged the card to, or null to place it automatically. */
  side: CardSide | null
  /** Show the area's width × height in the card. */
  showSize: boolean
  /** A colour shown in the card (hex), or null. */
  color: string | null
}

export interface BlurRegion extends Rect {
  id: number
}

export type Device = "none" | "browser" | "border"
export type Shadow = "none" | "soft" | "medium" | "hard"

export interface MockupState {
  /** False until the Mockup tool is opened (or after Reset): raw screenshot. */
  enabled: boolean
  device: Device
  radius: number
  shadow: Shadow
  background: string
  padding: number
  borderWidth: number
}

/** Everything undo/redo restores. */
export interface DocState {
  annotations: Annotation[]
  blurRegions: BlurRegion[]
  blurIntensity: number
  mockup: MockupState
}

export type CardSide = "right" | "left" | "bottom" | "top"

/** Where a card and its pin sit, in screenshot px (the card may lie outside the screenshot). */
export interface CardPlacement {
  side: CardSide
  /** Card top-left. */
  x: number
  y: number
  /** Pin centre. */
  pinX: number
  pinY: number
}

/** Extra room around the canvas for cards that don't fit inside it (canvas px). */
export interface Margin {
  left: number
  top: number
  right: number
  bottom: number
}

export interface BaseLayer {
  source: CanvasImageSource
  width: number
  height: number
  /** Where the screenshot's top-left sits on the canvas. */
  originX: number
  originY: number
  /** Room added around the screenshot (or mockup) for note cards. */
  margin: Margin
}

export interface MeasureState {
  hover: Rect | null
  a: Rect | null
  b: Rect | null
}

export type Draft =
  | { kind: "annotate"; rect: Rect }
  | { kind: "blur"; rect: Rect }
