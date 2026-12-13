import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Maximize, Minus, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import {
  ANNOTATE_HANDLE_HIT,
  AREA_MIN_DRAG,
  AREA_MIN_SIDE,
  BLUR_HANDLE_HIT,
  BLUR_MIN_SIZE,
  DRAG_THRESHOLD,
  PIN_HIT_DIST,
} from "../constants"
import { editor, useEditor } from "../editor"
import { isTypingTarget } from "../useShortcuts"
import { areaHandles, blurHandlePoints, drawScene, normalizeRect, type HandleMode } from "../render"
import type { Rect } from "../types"
import { AnnotationLayer } from "./AnnotationLayer"
import { BlurTrash } from "./BlurTrash"
import { MeasureOverlay } from "./MeasureOverlay"

type Interaction =
  | { kind: "none" }
  | { kind: "pan"; cx: number; cy: number; left: number; top: number }
  | { kind: "annotate-place"; sx: number; sy: number; dragging: boolean }
  | { kind: "pin-drag"; id: number; moved: boolean }
  /** Pressed on an area: a click selects it, a drag draws a new (nested) area. */
  | { kind: "area-press"; id: number; sx: number; sy: number }
  | { kind: "area-edit"; id: number; mode: HandleMode; sx: number; sy: number; start: Rect; changed: boolean }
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

/** Which part of a selected area is under the point: a handle, the inside (move), or nothing. */
function areaHitMode(x: number, y: number, r: Rect, s: number): HandleMode | null {
  const handles = areaHandles(r, s)
  const inside = x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
  // Small areas: the inside always moves; corner handles sit just outside it.
  if (inside && handles.length === 4) return "move"
  for (const [mode, hx, hy] of handles) {
    if (Math.hypot(x - hx, y - hy) <= ANNOTATE_HANDLE_HIT * s) return mode
  }
  return inside ? "move" : null
}

/** Moves or resizes an area; dragging an edge past the opposite one flips it. */
function resizeArea(start: Rect, mode: HandleMode, dx: number, dy: number): Rect {
  if (mode === "move") return { ...start, x: start.x + dx, y: start.y + dy }
  let l = start.x
  let t = start.y
  let r = start.x + start.w
  let b = start.y + start.h
  if (mode.includes("w")) l += dx
  if (mode.includes("e")) r += dx
  if (mode.includes("n")) t += dy
  if (mode.includes("s")) b += dy
  const x = Math.min(l, r)
  const y = Math.min(t, b)
  return { x, y, w: Math.max(AREA_MIN_SIDE, Math.abs(r - l)), h: Math.max(AREA_MIN_SIDE, Math.abs(b - t)) }
}

/** Crops a drawn or resized area to the screenshot. */
function cropToShot(r: Rect): Rect {
  const a = editor.clampPoint(r.x, r.y)
  const b = editor.clampPoint(r.x + r.w, r.y + r.h)
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }
}

/** Puts the caret back in the open note after dragging its area or pin. */
function refocusNote(id: number) {
  document.querySelector<HTMLTextAreaElement>(`[data-annotation-id="${id}"] textarea`)?.focus()
}

export function CanvasStage() {
  const base = useEditor((s) => s.base)
  const doc = useEditor((s) => s.doc)
  const draft = useEditor((s) => s.draft)
  const hoveredBlurId = useEditor((s) => s.hoveredBlurId)
  const selectedBlurId = useEditor((s) => s.selectedBlurId)
  const tool = useEditor((s) => s.tool)
  const zoom = useEditor((s) => s.zoom)
  const placements = useEditor((s) => s.placements)
  const editingId = useEditor((s) => s.editingId)
  const hoveredAreaId = useEditor((s) => s.hoveredAreaId)
  const uiScale = useEditor((s) => s.uiScale)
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
      placements,
      chrome: {
        draft,
        activeBlurIds: [hoveredBlurId, selectedBlurId],
        showBlurOutlines: tool === "blur",
        selectedId: tool === "annotate" ? editingId : null,
        hoveredId: tool === "annotate" ? hoveredAreaId : null,
      },
      uiScale,
    })
    const w = canvas.getBoundingClientRect().width
    if (w) editor.setViewScale(w / canvas.width)
  }, [base, doc, draft, hoveredBlurId, selectedBlurId, tool, placements, editingId, hoveredAreaId, uiScale])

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

  // Hold Space (with the pointer over the stage) to drag the view from any tool.
  const spaceHeld = useRef(false)
  const overStage = useRef(false)
  useEffect(() => {
    // The next pointer move sets the tool's own cursor again.
    const refreshCursor = () => {
      const canvas = canvasRef.current
      if (canvas && interaction.current.kind !== "pan") canvas.style.cursor = spaceHeld.current ? "grab" : ""
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target) || (!overStage.current && !spaceHeld.current)) return
      e.preventDefault()
      if (spaceHeld.current) return
      spaceHeld.current = true
      refreshCursor()
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code !== "Space" || !spaceHeld.current) return
      e.preventDefault()
      spaceHeld.current = false
      refreshCursor()
    }
    function onBlur() {
      spaceHeld.current = false
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", onBlur)
    }
  }, [])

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
    if (act.kind === "pan") {
      cursor = "grabbing"
    } else if (spaceHeld.current) {
      cursor = "grab"
    } else if (s.tool === "annotate") {
      const u = s.uiScale
      const pin = editor.pinAt(x, y, PIN_HIT_DIST * u)
      const editing = s.doc.annotations.find((a) => a.id === s.editingId)
      if (act.kind === "pin-drag") cursor = "grabbing"
      else if (act.kind === "area-edit") cursor = act.mode === "move" ? "grabbing" : CURSORS[act.mode]
      else if (editing) {
        const mode = editing.rect ? areaHitMode(x, y, editing.rect, u) : null
        if (mode) cursor = CURSORS[mode]
        else cursor = pin?.id === editing.id ? "grab" : "default"
      } else if (pin) cursor = "grab"
      else if (editor.areaAt(x, y)) cursor = "pointer"
      else cursor = editor.onShot(x, y) ? "crosshair" : "default"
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
    const p = toDoc(ev)
    const s = editor.getState()

    // Space + drag, or a middle-button drag, moves the view in any tool.
    if ((ev.button === 0 && spaceHeld.current) || ev.button === 1) {
      const el = scrollRef.current
      if (!el) return
      ev.preventDefault()
      ev.currentTarget.setPointerCapture(ev.pointerId)
      interaction.current = { kind: "pan", cx: ev.clientX, cy: ev.clientY, left: el.scrollLeft, top: el.scrollTop }
      updateCursor(p.x, p.y)
      return
    }
    if (ev.button !== 0) return

    if (s.tool === "annotate") {
      const u = s.uiScale
      const hit = editor.pinAt(p.x, p.y, PIN_HIT_DIST * u)
      const editing = s.doc.annotations.find((a) => a.id === s.editingId)
      const editArea = (id: number, rect: Rect, mode: HandleMode) => {
        interaction.current = { kind: "area-edit", id, mode, sx: p.x, sy: p.y, start: rect, changed: false }
      }
      const dragPin = (id: number) => {
        interaction.current = { kind: "pin-drag", id, moved: false }
      }
      if (editing) {
        // While a note is open, only it can be changed: its pin, area and handles.
        const mode = editing.rect ? areaHitMode(p.x, p.y, editing.rect, u) : null
        if (editing.rect && mode) editArea(editing.id, editing.rect, mode)
        else if (hit?.id === editing.id && editing.rect) editArea(editing.id, editing.rect, "move")
        else if (hit?.id === editing.id) dragPin(editing.id)
        else return
      } else if (hit) {
        editor.startEditing(hit.id)
        if (hit.rect) editArea(hit.id, hit.rect, "move")
        else dragPin(hit.id)
      } else {
        const area = ev.altKey ? null : editor.areaAt(p.x, p.y)
        if (area) interaction.current = { kind: "area-press", id: area.id, sx: p.x, sy: p.y }
        else if (editor.onShot(p.x, p.y)) interaction.current = { kind: "annotate-place", sx: p.x, sy: p.y, dragging: false }
        else return
      }
      const k = interaction.current.kind
      if (k === "area-edit" || k === "pin-drag") editor.beginDrag()
      ev.currentTarget.setPointerCapture(ev.pointerId)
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
      case "area-press": {
        // Dragging from inside an area draws a new area there (e.g. a button inside a card).
        if (Math.hypot(p.x - act.sx, p.y - act.sy) <= DRAG_THRESHOLD) break
        interaction.current = { kind: "annotate-place", sx: act.sx, sy: act.sy, dragging: true }
        editor.setHoveredArea(null)
        editor.setDraft({ kind: "annotate", rect: cropToShot(normalizeRect(act.sx, act.sy, p.x, p.y)) })
        break
      }
      case "annotate-place": {
        if (!act.dragging && Math.hypot(p.x - act.sx, p.y - act.sy) > DRAG_THRESHOLD) act.dragging = true
        if (act.dragging) editor.setDraft({ kind: "annotate", rect: cropToShot(normalizeRect(act.sx, act.sy, p.x, p.y)) })
        break
      }
      case "area-edit": {
        const dx = p.x - act.sx
        const dy = p.y - act.sy
        if (!act.changed && Math.hypot(dx, dy) <= DRAG_THRESHOLD / 2) break
        act.changed = true
        const next = resizeArea(act.start, act.mode, dx, dy)
        // Moving keeps the size (slides along the edge); resizing crops at the edge.
        editor.setArea(act.id, act.mode === "move" ? next : cropToShot(next))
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
        if (s.tool === "annotate") editor.setHoveredArea(editor.areaAt(p.x, p.y)?.id ?? null)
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
      case "area-press":
        if (!cancelled) editor.startEditing(act.id)
        break
      case "annotate-place": {
        editor.setDraft(null)
        if (cancelled) break
        const r = cropToShot(normalizeRect(act.sx, act.sy, p.x, p.y))
        // A tiny drag is a click that wobbled: drop a pin. A thin one (a divider, a
        // border) still makes an area, at least AREA_MIN_SIDE px thick.
        if (act.dragging && Math.max(r.w, r.h) >= AREA_MIN_DRAG) {
          editor.addAnnotation(0, 0, editor.clampArea(r, AREA_MIN_SIDE))
        } else {
          editor.addAnnotation(act.sx, act.sy, null)
        }
        break
      }
      case "area-edit":
        editor.endAreaEdit(act.id, act.changed)
        editor.endDrag()
        refocusNote(act.id)
        break
      case "pin-drag":
        editor.endPinDrag(act.id, act.moved)
        editor.endDrag()
        refocusNote(act.id)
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
    if (s.tool === "annotate") editor.setHoveredArea(null)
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
      <main
        ref={scrollRef}
        className="flex min-h-0 flex-1 overflow-auto p-8"
        onPointerEnter={() => (overStage.current = true)}
        onPointerLeave={() => (overStage.current = false)}
      >
        <div className="relative m-auto shrink-0 animate-in rounded-sm shadow-lg ring-1 ring-foreground/5 duration-300 fade-in-0 zoom-in-95">
          <canvas
            ref={canvasRef}
            width={base.width}
            height={base.height}
            aria-label="Screenshot canvas"
            className="block h-auto touch-none select-none"
            style={{ width: Math.max(1, Math.round(base.width * scale)) }}
            onPointerDown={onPointerDown}
            onMouseDown={(e) => {
              // Middle button pans; stop Chrome's auto-scroll from taking over.
              if (e.button === 1) e.preventDefault()
            }}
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
