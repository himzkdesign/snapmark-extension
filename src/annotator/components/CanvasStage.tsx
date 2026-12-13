import { useEffect, useLayoutEffect, useRef } from "react"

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
      const pin = editor.pinAt(x, y, PIN_HIT_DIST)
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
      const hit = editor.pinAt(p.x, p.y, PIN_HIT_DIST)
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

  return (
    <main ref={scrollRef} className="min-w-0 flex-1 overflow-auto bg-canvas p-10">
      <div className="relative mx-auto w-fit max-w-full rounded-sm shadow-sm ring-1 ring-foreground/5">
        <canvas
          ref={canvasRef}
          width={base.width}
          height={base.height}
          aria-label="Screenshot canvas"
          className="block h-auto max-w-full touch-none select-none"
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
  )
}
