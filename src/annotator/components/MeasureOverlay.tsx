import { cn } from "@/lib/utils"
import { editor, useEditor } from "../editor"
import type { Rect } from "../types"

type Tone = "a" | "b"

const toneClass: Record<Tone, string> = {
  a: "border-blue-500 bg-blue-500/10",
  b: "border-red-500 bg-red-500/10",
}

function useToCss() {
  const base = useEditor((s) => s.base)
  const vs = useEditor((s) => s.viewScale)
  return (r: Rect) => ({
    left: (r.x + (base?.originX ?? 0)) * vs,
    top: (r.y + (base?.originY ?? 0)) * vs,
    width: r.w * vs,
    height: r.h * vs,
  })
}

const Label = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "absolute flex h-5 items-center rounded-sm px-1 font-mono text-[11px] font-medium whitespace-nowrap text-white",
      className
    )}
    {...props}
  />
)

/** DevTools-style region highlight and centre-to-centre spacing between two regions. */
export function MeasureOverlay() {
  const tool = useEditor((s) => s.tool)
  const m = useEditor((s) => s.measure)
  const toCss = useToCss()
  if (tool !== "measure") return null

  const b = m.b ?? (m.a ? m.hover : null)
  const hoverOnly = !m.a ? m.hover : null

  const box = (r: Rect, tone: Tone) => (
    <div className={cn("absolute border-2", toneClass[tone])} style={toCss(r)} />
  )

  let spacing: React.ReactNode = null
  if (m.a && b) {
    const A = toCss(m.a)
    const B = toCss(b)
    const ax = A.left + A.width / 2
    const ay = A.top + A.height / 2
    const bx = B.left + B.width / 2
    const by = B.top + B.height / 2
    const vs = editor.getState().viewScale || 1
    const hGap = Math.abs(bx - ax)
    const vGap = Math.abs(by - ay)
    spacing = (
      <>
        {hGap >= 2 && (
          <>
            <div className="absolute bg-red-500" style={{ left: Math.min(ax, bx), top: ay - 1, width: hGap, height: 2 }} />
            <Label className="-translate-x-1/2 -translate-y-6 bg-red-500" style={{ left: Math.min(ax, bx) + hGap / 2, top: ay }}>
              {Math.round(hGap / vs)}px
            </Label>
          </>
        )}
        {vGap >= 2 && (
          <>
            <div className="absolute bg-red-500" style={{ left: ax - 1, top: Math.min(ay, by), width: 2, height: vGap }} />
            <Label className="translate-x-2 -translate-y-1/2 bg-red-500" style={{ left: ax, top: Math.min(ay, by) + vGap / 2 }}>
              {Math.round(vGap / vs)}px
            </Label>
          </>
        )}
      </>
    )
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
      {hoverOnly && (
        <>
          {box(hoverOnly, "a")}
          <Label
            className="-translate-x-1/2 -translate-y-6 bg-blue-500"
            style={{ left: toCss(hoverOnly).left + toCss(hoverOnly).width / 2, top: toCss(hoverOnly).top }}
          >
            {hoverOnly.w}×{hoverOnly.h}
          </Label>
        </>
      )}
      {m.a && box(m.a, "a")}
      {b && box(b, "b")}
      {spacing}
    </div>
  )
}
