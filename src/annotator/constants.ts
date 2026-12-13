import { space } from "@/lib/spacing"
import type { Category, MockupState, Tool } from "./types"

export const FEEDBACK_FORM_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLScJZ2tJnltWvPLGOu0JIXio7V6lReIwOWa4-fRC8_k7YwB1EA/viewform?usp=dialog"

export const CATEGORY_OPTIONS: { value: Category; label: string; color: string }[] = [
  { value: "", label: "No category", color: "#9CA3AF" },
  { value: "UI", label: "UI", color: "#22C55E" },
  { value: "Copy", label: "Copy", color: "#3B82F6" },
  { value: "Bug", label: "Bug", color: "#EC4899" },
  { value: "Question", label: "Question", color: "#F97316" },
]

export function categoryColor(cat: Category): string {
  return CATEGORY_OPTIONS.find((c) => c.value === cat)?.color ?? "#9CA3AF"
}

export function categoryLabel(cat: Category): string {
  return CATEGORY_OPTIONS.find((c) => c.value === cat)?.label ?? "No category"
}

export const TOOL_SHORTCUTS: Record<Tool, string> = {
  select: "V",
  annotate: "A",
  blur: "B",
  measure: "D",
  mockup: "M",
}

/* Canvas geometry (canvas px). Sizes follow the 8pt grid. */
export const PIN_R = 16
export const PIN_RING_R = 20
export const PIN_HIT_DIST = 24
export const ANNOTATE_RECT_RADIUS = 8
export const DRAG_THRESHOLD = 4

/* Cards (CSS px) */
export const CARD_WIDTH = 256
export const CARD_GAP = space(1)
export const CARD_MARGIN = space(1)
export const CARD_FALLBACK_HEIGHT = 96

/* Blur */
export const BLUR_MIN = 2
export const BLUR_MAX = 30
export const BLUR_DEFAULT = 10
export const BLUR_HANDLE_HIT = 8
export const BLUR_HANDLE_SIZE = 8
export const BLUR_MIN_SIZE = 4

/* Measure */
export const MEASURE_TOLERANCE = 28

/* Mockup */
export const MOCKUP_BAR_H = space(6)
export const BORDER_WIDTH_MAX = 20

export const DEFAULT_MOCKUP: MockupState = {
  enabled: false,
  device: "none",
  radius: 0,
  shadow: "none",
  background: "#f5f5f5",
  padding: space(6),
  borderWidth: 2,
}

export const RADIUS_OPTIONS = [
  { value: 0, label: "None" },
  { value: 8, label: "Small" },
  { value: 16, label: "Medium" },
  { value: 24, label: "iOS" },
]

export const SHADOW_OPTIONS = [
  { value: "none", label: "None" },
  { value: "soft", label: "Soft" },
  { value: "medium", label: "Med" },
  { value: "hard", label: "Hard" },
] as const

/** S / M / L — all on the 8pt grid. */
export const PADDING_OPTIONS = [
  { value: space(3), label: "S" },
  { value: space(6), label: "M" },
  { value: space(10), label: "L" },
]

export const BACKGROUND_OPTIONS = [
  { value: "#ffffff", label: "White", css: "#ffffff" },
  { value: "#f5f5f5", label: "Light", css: "#f5f5f5" },
  { value: "#e0e0e0", label: "Gray", css: "#e0e0e0" },
  { value: "#1a1a1a", label: "Dark", css: "#1a1a1a" },
  {
    value: "gradient-blue",
    label: "Blue gradient",
    css: "linear-gradient(135deg, #667eea, #764ba2)",
  },
  {
    value: "gradient-pink",
    label: "Pink gradient",
    css: "linear-gradient(135deg, #f093fb, #f5576c)",
  },
]
