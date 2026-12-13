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
  hand: "H",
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
/** Area resize handles and their hit radius (UI px, × uiScale). */
export const ANNOTATE_HANDLE_SIZE = 8
export const ANNOTATE_HANDLE_HIT = 12
/** Extra reach around an area when clicking it, so tiny areas stay easy to hit (UI px). */
export const AREA_HIT_SLOP = 4
/** A drag shorter than this (screenshot px, longest side) drops a pin instead of an area. */
export const AREA_MIN_DRAG = 8
/** Smallest area side (screenshot px), so a perfectly straight drag still makes an area. */
export const AREA_MIN_SIDE = 2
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

/* Mockup ranges (canvas px, on the 4/8pt grid) */
export const PADDING_MAX = space(20)
export const RADIUS_MAX = space(6)

/**
 * Mesh-gradient wallpapers: a base colour plus soft radial blobs. Drawn on the
 * canvas for export and as CSS for thumbnails, from the same numbers.
 * Blob: x, y (0–1 of the canvas), r (0–1 of the distance to the farthest corner), colour.
 */
export interface Wallpaper {
  id: string
  label: string
  base: string
  blobs: [number, number, number, string][]
}

export const WALLPAPERS: Wallpaper[] = [
  { id: "wp:lilac", label: "Lilac", base: "#f3efff", blobs: [[0.1, 0.1, 0.8, "#c4b5fd"], [0.95, 0.2, 0.7, "#fbcfe8"], [0.6, 1, 0.8, "#fed7aa"]] },
  { id: "wp:aurora", label: "Aurora", base: "#0f172a", blobs: [[0.15, 0.15, 0.75, "#7c3aed"], [0.9, 0.3, 0.7, "#06b6d4"], [0.45, 1, 0.75, "#10b981"]] },
  { id: "wp:peach", label: "Peach", base: "#fff7ed", blobs: [[0, 0, 0.8, "#fdba74"], [1, 0.3, 0.7, "#f9a8d4"], [0.4, 1, 0.8, "#fde68a"]] },
  { id: "wp:ocean", label: "Ocean", base: "#0c4a6e", blobs: [[0.2, 0.1, 0.8, "#38bdf8"], [0.9, 0.9, 0.8, "#6366f1"], [0.75, 0.15, 0.5, "#2dd4bf"]] },
  { id: "wp:mint", label: "Mint", base: "#ecfdf5", blobs: [[0.1, 0.2, 0.8, "#6ee7b7"], [0.9, 0.85, 0.8, "#93c5fd"], [0.85, 0.1, 0.5, "#d9f99d"]] },
  { id: "wp:sunset", label: "Sunset", base: "#7c2d12", blobs: [[0.1, 0.95, 0.85, "#f97316"], [0.9, 0.1, 0.8, "#db2777"], [0.5, 0.5, 0.45, "#facc15"]] },
  { id: "wp:dusk", label: "Dusk", base: "#1e1b4b", blobs: [[0, 1, 0.9, "#db2777"], [1, 0, 0.8, "#4f46e5"], [0.6, 0.6, 0.45, "#f472b6"]] },
  { id: "wp:graphite", label: "Graphite", base: "#18181b", blobs: [[0.2, 0.1, 0.8, "#52525b"], [0.9, 0.9, 0.7, "#3f3f46"], [0.8, 0.2, 0.4, "#71717a"]] },
]

export const SOLID_BACKGROUNDS = [
  { value: "#ffffff", label: "White" },
  { value: "#f5f3f1", label: "Stone" },
  { value: "#d6d3d1", label: "Pebble" },
  { value: "#0c0a09", label: "Ink" },
]

export function wallpaperById(id: string): Wallpaper | undefined {
  return WALLPAPERS.find((w) => w.id === id)
}

/** CSS for a background value (wallpaper id or colour), for swatches. */
export function backgroundCss(value: string): string {
  const wp = wallpaperById(value)
  if (!wp) return value
  const layers = wp.blobs.map(
    ([x, y, r, color]) => `radial-gradient(circle at ${x * 100}% ${y * 100}%, ${color} 0%, ${color}00 ${r * 100}%)`
  )
  return [...layers, wp.base].join(", ")
}

/** What the Mockup tool applies when first opened: a styled shot, ready to share. */
export const DEFAULT_MOCKUP: MockupState = {
  enabled: false,
  device: "none",
  radius: space(2),
  shadow: "medium",
  background: "wp:lilac",
  padding: space(8),
  borderWidth: 2,
}

export const SHADOW_OPTIONS = [
  { value: "none", label: "None" },
  { value: "soft", label: "Soft" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Strong" },
] as const
