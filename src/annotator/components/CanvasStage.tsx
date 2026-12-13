import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Maximize, Minus, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { BLUR_HANDLE_HIT, BLUR_MIN_SIZE, DRAG_THRESHOLD, PIN_HIT_DIST } from "../constants"
import { editor, useEditor } from "../editor"
import { blurHandlePoints, drawScene, normalizeRect } from "../render"
import type { Rect } from "../types"
import { AnnotationLayer } from "./AnnotationLayer"
import { BlurTrash } from "./BlurTrash"
import { MeasureOverlay } from "./MeasureOverlay"

type HandleMode = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e"

type Interaction =
  | { kind: "none" }
  | { kind: "pan"; cx: number; cy: number; left: number; top: number }
  | { kind: "annotate-place"; sx: number; sy: number; dragging: boolean }
  | { kind: "pin-drag"; id: number; moved: boolean }
  | { kind: "blur-draw"; sx: number; sy: number }
  | { kind: "blur-edit"; id: number; mode: HandleMode; sx: number; sy: number; start: Rect; changed: boolean }

const HANDLE_MODES: HandleMode[] = ["nw", "ne", "sw", "se", "n", "s", "w", "e"]

const CURSORS: Record<HandleMode, string> = {
  move: "move",
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
}

function blurHandleAt(x: number, y: number, r: Rect): HandleMode | null {
  const pts = blurHandlePoints(r)
  for (let i = 0; i < pts.length; i++) {
    if (Math.hypot(x - pts[i][0], y - pts[i][1]) <= BLUR_HANDLE_HIT) return HANDLE_MODES[i]
  }
  if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return "move"
  return null
}

function resizeRect(start: Rect, mode: HandleMode, dx: number, dy: number): Rect | null {
  if (mode === "move") return { ...start, x: start.x + dx, y: start.y + dy }
  let { x, y, w, h } = start
  if (mode.includes("e")) w = start.w + dx
  if (mode.includes("w")) {
    x = start.x + dx
    w = start.w - dx
  }
  if (mode.includes("s")) h = start.h + dy
  if (mode.includes("n")) {
    y = start.y + dy
    h = start.h - dy
  }
  return w > BLUR_MIN_SIZE && h > BLUR_MIN_SIZE ? { x, y, w, h } : null
}

export function CanvasStage() {
  const base = useEditor((s) => s.base)
  const doc = useEditor((s) => s.doc)
  const draft = useEditor((s) => s.draft)
  const hoveredBlurId = useEditor((s) => s.hoveredBlurId)
  const selectedBlurId = useEditor((s) => s.selectedBlurId)
  const tool = useEditor((s) => s.tool)
  const zoom = useEditor((s) => s.zoom)
  const [area, setArea] = useState({ w: 0, h: 0 })

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollRef = useRef<HTMLElement>(null)
  const interaction = useRef<Interaction>({ kind: "none" })
  const measureFrame = useRef(0)

  // Paint whenever the document or editor chrome changes.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !base) return
    if (canvas.width !== base.width) canvas.width = base.width
    if (canvas.height !== base.height) canvas.height = base.height
    drawScene(canvas, {
      base,
      doc,
      chrome: { draft, activeBlurIds: [hoveredBlurId, selectedBlurId], showBlurOutlines: tool === "blur" },
      uiScale: editor.getState().uiScale,
    })
    const w = canvas.getBoundingClientRect().width
    if (w) editor.setViewScale(w / canvas.width)
  }, [base, doc, draft, hoveredBlurId, selectedBlurId, tool])

  // Track on-screen scale (window resizes, sidebar changes…).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => {
      const w = canvas.getBoundingClientRect().width
      if (w && canvas.width) editor.setViewScale(w / canvas.width)
    })
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  useEffect(() => () => cancelAnimationFrame(measureFrame.current), [])

  // Available room for "fit", and pinch / ⌘-scroll zoom anchored at the cursor.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const cs = getComputedStyle(el)
      const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
      const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
      setArea({ w: el.clientWidth - padX, h: el.clientHeight - padY })
    })
    ro.observe(el)
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const canvas = canvasRef.current
      if (!canvas) return
      const before = canvas.getBoundingClientRect()
      const fx = (e.clientX - before.left) / before.width
      const fy = (e.clientY - before.top) / before.height
      editor.zoomBy(Math.exp(-e.deltaY * 0.01))
      requestAnimationFrame(() => {
        const after = canvas.getBoundingClientRect()
        el!.scrollLeft += after.left + fx * after.width - e.clientX
        el!.scrollTop += after.top + fy * after.height - e.clientY
      })
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => {
      ro.disconnect()
      el.removeEventListener("wheel", onWheel)
    }
  }, [])

  /** Pointer → screenshot coordinates. */
  function toDoc(ev: React.PointerEvent) {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    const b = editor.getState().base!
    return {
      x: ((ev.clientX - rect.left) * canvas.width) / rect.width - b.originX,
      y: ((ev.clientY - rect.top) * canvas.height) / rect.height - b.originY,
    }
  }

  function updateCursor(x: number, y: number) {
    const canvas = canvasRef.current
    if (!canvas) return
    const s = editor.getState()
    const act = interaction.current
    let cursor = "default"
    if (s.tool === "hand") {
      cursor = act.kind === "pan" ? "grabbing" : "grab"
    } else if (s.tool === "annotate") {
      const pin = editor.pinAt(x, y, PIN_HIT_DIST * s.uiScale)
      if (act.kind === "pin-drag") cursor = "grabbing"
      else if (pin && (s.editingId == null || pin.id === s.editingId)) cursor = "grab"
      else cursor = s.editingId == null ? "crosshair" : "default"
    } else if (s.tool === "blur") {
      if (act.kind === "blur-edit") cursor = CURSORS[act.mode]
      else {
        const r = editor.blurAt(x, y)
        const mode = r ? blurHandleAt(x, y, r) : null
        cursor = mode ? CURSORS[mode] : "crosshair"
      }
    } else if (s.tool === "measure") {
      cursor = "crosshair"
    }
    canvas.style.cursor = cursor
  }

  function onPointerDown(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (ev.button !== 0) return
    const p = toDoc(ev)
    const s = editor.getState()

    if (s.tool === "hand") {
      const el = scrollRef.current
      if (!el) return
      ev.currentTarget.setPointerCapture(ev.pointerId)
      interaction.current = { kind: "pan", cx: ev.clientX, cy: ev.clientY, left: el.scrollLeft, top: el.scrollTop }
    } else if (s.tool === "annotate") {
      const hit = editor.pinAt(p.x, p.y, PIN_HIT_DIST * s.uiScale)
      if (s.editingId != null && hit?.id !== s.editingId) return
      ev.currentTarget.setPointerCapture(ev.pointerId)
      if (hit) {
        if (hit.saved) editor.startEditing(hit.id)
        interaction.current = { kind: "pin-drag", id: hit.id, moved: false }
      } else {
        interaction.current = { kind: "annotate-place", sx: p.x, sy: p.y, dragging: false }
      }
    } else if (s.tool === "blur") {
      ev.currentTarget.setPointerCapture(ev.pointerId)
      const r = editor.blurAt(p.x, p.y)
      const mode = r ? blurHandleAt(p.x, p.y, r) : null
      if (r && mode) {
        editor.selectBlur(r.id)
        interaction.current = { kind: "blur-edit", id: r.id, mode, sx: p.x, sy: p.y, start: { x: r.x, y: r.y, w: r.w, h: r.h }, changed: false }
      } else {
        editor.selectBlur(null)
        interaction.current = { kind: "blur-draw", sx: p.x, sy: p.y }
      }
    } else if (s.tool === "measure") {
      const region = editor.regionAt(p.x, p.y)
      if (!region) return
      const m = s.measure
      if (!m.a || m.b) editor.setMeasure({ a: region, b: null, hover: null })
      else editor.setMeasure({ b: region, hover: null })
    }
    updateCursor(p.x, p.y)
  }

  function onPointerMove(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (!editor.getState().base) return
    const p = toDoc(ev)
    const act = interaction.current
    const s = editor.getState()

    switch (act.kind) {
      case "pan": {
        const el = scrollRef.current
        if (el) {
          el.scrollLeft = act.left - (ev.clientX - act.cx)
          el.scrollTop = act.top - (ev.clientY - act.cy)
        }
        break
      }
      case "annotate-place": {
        if (!act.dragging && Math.hypot(p.x - act.sx, p.y - act.sy) > DRAG_THRESHOLD) act.dragging = true
        if (act.dragging) editor.setDraft({ kind: "annotate", rect: normalizeRect(act.sx, act.sy, p.x, p.y) })
        break
      }
      case "pin-drag":
        act.moved = true
        editor.movePin(act.id, p.x, p.y)
        break
      case "blur-draw":
        editor.setDraft({ kind: "blur", rect: normalizeRect(act.sx, act.sy, p.x, p.y) })
        break
      case "blur-edit": {
        const next = resizeRect(act.start, act.mode, p.x - act.sx, p.y - act.sy)
        if (next) {
          act.changed = true
          editor.updateBlur(act.id, next)
        }
        break
      }
      case "none":
        if (s.tool === "blur") editor.setHoveredBlur(editor.blurAt(p.x, p.y)?.id ?? null)
        if (s.tool === "measure") {
          cancelAnimationFrame(measureFrame.current)
          measureFrame.current = requestAnimationFrame(() => {
            editor.setMeasure({ hover: editor.regionAt(p.x, p.y) })
          })
        }
        break
    }
    updateCursor(p.x, p.y)
  }

  function finishInteraction(ev: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) {
    const act = interaction.current
    interaction.current = { kind: "none" }
    if (ev.currentTarget.hasPointerCapture(ev.pointerId)) ev.currentTarget.releasePointerCapture(ev.pointerId)
    const p = toDoc(ev)

    switch (act.kind) {
      case "annotate-place": {
        editor.setDraft(null)
        if (cancelled) break
        const base = editor.getState().base!
        if (act.dragging) {
          const r = normalizeRect(act.sx, act.sy, p.x, p.y)
          if (r.w < BLUR_MIN_SIZE || r.h < BLUR_MIN_SIZE) break
          // Pin goes on the rect edge facing the canvas centre.
          const midX = base.width / 2 - base.originX
          const onLeftHalf = r.x + r.w / 2 < midX
          editor.addAnnotation(onLeftHalf ? r.x + r.w : r.x, r.y + r.h / 2, r)
        } else {
          editor.addAnnotation(act.sx, act.sy, null)
        }
        break
      }
      case "pin-drag":
        editor.endPinDrag(act.id, act.moved)
        break
      case "blur-draw": {
        editor.setDraft(null)
        const r = normalizeRect(act.sx, act.sy, p.x, p.y)
        if (!cancelled && r.w >= BLUR_MIN_SIZE && r.h >= BLUR_MIN_SIZE) editor.addBlur(r)
        break
      }
      case "blur-edit":
        if (act.changed) editor.commit()
        break
    }
    updateCursor(p.x, p.y)
  }

  function onPointerLeave(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (interaction.current.kind !== "none") return
    const s = editor.getState()
    const to = ev.relatedTarget
    const toTrash = to instanceof Element && to.closest("[data-blur-trash]")
    if (s.tool === "blur" && !toTrash) editor.setHoveredBlur(null)
    if (s.tool === "measure") {
      cancelAnimationFrame(measureFrame.current)
      editor.setMeasure({ hover: null })
    }
  }

  if (!base) return null

  // Fit: the whole canvas in view (long full-page captures fit their width), never enlarged.
  const fitW = area.w > 0 ? area.w / base.width : 1
  const fitH = area.h > 0 ? area.h / base.height : 1
  const fit = Math.min(1, base.height / base.width > 2 ? fitW : Math.min(fitW, fitH))
  const scale = zoom ?? fit

  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      <main ref={scrollRef} className="flex min-h-0 flex-1 overflow-auto p-8">
        <div className="relative m-auto shrink-0 animate-in rounded-sm shadow-lg ring-1 ring-foreground/5 duration-300 fade-in-0 zoom-in-95">
          <canvas
            ref={canvasRef}
            width={base.width}
            height={base.height}
            aria-label="Screenshot canvas"
            className="block h-auto touch-none select-none"
            style={{ width: Math.max(1, Math.round(base.width * scale)) }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => finishInteraction(e, false)}
            onPointerCancel={(e) => finishInteraction(e, true)}
            onPointerLeave={onPointerLeave}
          />
          <MeasureOverlay />
          <AnnotationLayer />
          <BlurTrash />
        </div>
      </main>
      <ZoomBar fitted={zoom == null} />
    </div>
  )
}

const isMac = navigator.platform.toUpperCase().includes("MAC")
const MOD = isMac ? "⌘" : "Ctrl+"

function ZoomBar({ fitted }: { fitted: boolean }) {
  const vs = useEditor((s) => s.viewScale)
  const item = (label: string, onClick: () => void, icon: React.ReactNode, shortcut: string) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">
        {label} <span className="text-background/60">{shortcut}</span>
      </TooltipContent>
    </Tooltip>
  )
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-background/90 p-1 shadow-lg ring-1 ring-foreground/10 backdrop-blur">
        {item("Zoom out", () => editor.zoomBy(1 / 1.25), <Minus />, `${MOD}−`)}
        <span className="w-12 text-center text-xs font-medium tabular-nums" aria-live="polite">
          {Math.round(vs * 100)}%
        </span>
        {item("Zoom in", () => editor.zoomBy(1.25), <Plus />, `${MOD}+`)}
        <span className="mx-1 h-4 w-px bg-border" />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={fitted ? "secondary" : "ghost"}
              size="sm"
              className="h-8"
              aria-pressed={fitted}
              onClick={() => editor.setZoom(null)}
            >
              <Maximize />
              Fit
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">
            Fit to window <span className="text-background/60">{MOD}0</span>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
