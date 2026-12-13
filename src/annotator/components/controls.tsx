import { useRef, useState } from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * The one selected style for picker tiles (swatches, frames, shadows): a 2px ink
 * outline with a 2px gap, so it reads on any fill without changing the tile itself.
 */
export const SELECTED_OUTLINE = "outline-2 outline-offset-2 outline-foreground outline-solid"

/**
 * Scrub field: a slider shaped like an input. The label sits on the left, the
 * value on the right, and the fill shows where the value is in its range.
 * Click or drag anywhere to set it; arrow keys step (Shift: ×10).
 * `onChange` previews live; `onCommit` fires once when the gesture ends.
 */
export function ScrubField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "px",
  onChange,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (n: number) => void
  onCommit: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0

  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n / step) * step))

  function fromPointer(clientX: number) {
    const r = ref.current!.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    const next = clamp(min + t * (max - min))
    if (next !== value) onChange(next)
  }

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value}${unit}`}
      className={cn(
        "group/scrub relative flex h-8 cursor-ew-resize items-center justify-between overflow-hidden rounded-lg bg-muted px-2 text-sm outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50",
        dragging && "ring-1 ring-foreground/10"
      )}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragging(true)
        fromPointer(e.clientX)
      }}
      onPointerMove={(e) => {
        if (dragging) fromPointer(e.clientX)
      }}
      onPointerUp={(e) => {
        if (!dragging) return
        e.currentTarget.releasePointerCapture(e.pointerId)
        setDragging(false)
        onCommit()
      }}
      onKeyDown={(e) => {
        const big = e.shiftKey ? 10 : 1
        let next: number | null = null
        if (e.key === "ArrowRight" || e.key === "ArrowUp") next = clamp(value + step * big)
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = clamp(value - step * big)
        else if (e.key === "Home") next = min
        else if (e.key === "End") next = max
        if (next == null) return
        e.preventDefault()
        e.stopPropagation()
        if (next !== value) onChange(next)
      }}
      onKeyUp={(e) => {
        if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") onCommit()
      }}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 bg-foreground/10 transition-[width] duration-75 group-hover/scrub:bg-foreground/15",
          dragging && "bg-foreground/15"
        )}
        style={{ width: `${pct}%` }}
      >
        <span className="absolute top-1/2 right-0 h-4 w-1 -translate-y-1/2 rounded-full bg-foreground/40" />
      </span>
      <span className="relative font-medium">{label}</span>
      <span className="relative text-muted-foreground tabular-nums">
        {value}
        {unit && <span className="text-xs">{unit}</span>}
      </span>
    </div>
  )
}

/** Collapsible inspector section with a bold title, like a properties panel. */
export function PanelSection({
  title,
  defaultOpen = true,
  action,
  children,
}: {
  title: string
  defaultOpen?: boolean
  action?: React.ReactNode
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="flex flex-col gap-2 border-b pb-4 last:border-b-0 last:pb-0">
      <div className="flex h-8 items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex flex-1 items-center gap-1 rounded-md text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {title}
          <ChevronDown
            className={cn("size-4 text-muted-foreground transition-transform duration-200", !open && "-rotate-90")}
          />
        </button>
        {action}
      </div>
      {open && <div className="flex animate-in flex-col gap-2 duration-200 fade-in-0">{children}</div>}
    </section>
  )
}

/** Visual preset tile (frames, shadows): a small preview with a caption. */
export function PresetTile({
  selected,
  label,
  onSelect,
  children,
}: {
  selected: boolean
  label: string
  onSelect: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="group/tile flex flex-1 flex-col items-center gap-1 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span
        className={cn(
          "flex h-12 w-full items-center justify-center rounded-lg bg-muted ring-1 ring-transparent transition-all duration-200 group-hover/tile:ring-foreground/15",
          selected && SELECTED_OUTLINE
        )}
      >
        {children}
      </span>
      <span className={cn("text-xs text-muted-foreground", selected && "font-medium text-foreground")}>{label}</span>
    </button>
  )
}

/** Round colour/wallpaper swatch. */
export function Swatch({
  selected,
  label,
  background,
  onSelect,
}: {
  selected: boolean
  label: string
  background: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onSelect}
      className={cn(
        "aspect-square w-full rounded-lg ring-1 ring-foreground/10 ring-inset transition-transform duration-200 outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50",
        selected && SELECTED_OUTLINE
      )}
      style={{ background }}
    />
  )
}
