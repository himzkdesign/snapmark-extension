export type Tool = "select" | "annotate" | "blur" | "measure" | "mockup"

export type Category = "" | "UI" | "Copy" | "Bug" | "Question"

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Annotation pins, highlight rects and blur regions are stored in *screenshot*
 * space (0,0 = top-left of the captured image). The mockup frame only shifts
 * where the screenshot sits on the canvas, so document coordinates never change
 * when the frame does.
 */
export interface Annotation {
  id: number
  pinX: number
  pinY: number
  category: Category
  text: string
  saved: boolean
  rect: Rect | null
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

/** Card position relative to its pin, in canvas pixels. */
export interface CardPlacement {
  side: CardSide
  dx: number
  dy: number
}

export interface BaseLayer {
  source: CanvasImageSource
  width: number
  height: number
  /** Where the screenshot's top-left sits on the canvas. */
  originX: number
  originY: number
}

export interface MeasureState {
  hover: Rect | null
  a: Rect | null
  b: Rect | null
}

export type Draft =
  | { kind: "annotate"; rect: Rect }
  | { kind: "blur"; rect: Rect }
