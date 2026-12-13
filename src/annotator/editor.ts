/**
 * Annotator state store. One instance per page; React subscribes via `useEditor`.
 * All updates are immutable so React can compare by reference.
 */
import { useSyncExternalStore } from "react"

import {
  claimScreenshot,
  LEGACY_STORAGE_KEYS,
  loadScreenshot,
  loadTabScreenshot,
  purgeClosedTabs,
  type StoredScreenshot,
} from "@/lib/screenshot-idb"
import { defaultExportFilename } from "@/lib/filename"
import { space } from "@/lib/spacing"
import {
  AREA_HIT_SLOP,
  BLUR_DEFAULT,
  BLUR_MAX,
  BLUR_MIN,
  CARD_FALLBACK_HEIGHT,
  CARD_GAP,
  CARD_WIDTH,
  DEFAULT_MOCKUP,
  PIN_RING_R,
} from "./constants"
import { marginFor, NO_MARGIN, pinBox, placeAll, sameMargin, type PlaceItem } from "./layout"
import { PixelBuffer } from "./measure"
import {
  buildExportCanvas,
  composeBase,
  computeMockupLayout,
  FONT_MONO,
  FONT_SANS,
  hasContent,
  pinOf,
  uiScaleFor,
  type CardRect,
} from "./render"
import type {
  Annotation,
  BaseLayer,
  CardPlacement,
  CardSide,
  Category,
  DocState,
  Draft,
  Margin,
  MeasureState,
  MockupState,
  Rect,
  Tool,
} from "./types"

export interface EditorState {
  status: "loading" | "ready" | "empty" | "error"
  tool: Tool
  doc: DocState
  base: BaseLayer | null
  editingId: number | null
  /** Annotation area under the pointer (Annotate tool). */
  hoveredAreaId: number | null
  hoveredBlurId: number | null
  selectedBlurId: number | null
  measure: MeasureState
  draft: Draft | null
  /** Where each card and area pin sits (screenshot px). */
  placements: Record<number, CardPlacement>
  /** Rendered card size (CSS px), reported by each card. */
  cardSizes: Record<number, { w: number; h: number }>
  /** On-screen CSS px per canvas px. */
  viewScale: number
  /** Chosen zoom (CSS px per canvas px), or null to fit the canvas to the window. */
  zoom: number | null
  /** Canvas px per UI px for pins and note cards (fixed per screenshot). */
  uiScale: number
  canUndo: boolean
  canRedo: boolean
  filename: string
}

const HISTORY_LIMIT = 100
export const ZOOM_MIN = 0.1
export const ZOOM_MAX = 4
const EMPTY_MEASURE: MeasureState = { hover: null, a: null, b: null }

const initialDoc: DocState = {
  annotations: [],
  blurRegions: [],
  blurIntensity: BLUR_DEFAULT,
  mockup: DEFAULT_MOCKUP,
}

export const clampBlur = (n: number) =>
  Math.max(BLUR_MIN, Math.min(BLUR_MAX, Number.isFinite(n) ? Math.round(n) : BLUR_DEFAULT))

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("Image failed to load"))
    img.src = src
  })
}

/** A new capture from the popup, or one handed over by a v1 build. */
async function readPendingCapture(): Promise<StoredScreenshot | null> {
  const row = await loadScreenshot()
  if (row) return row
  // v1 builds handed screenshots over through chrome.storage.local.
  const legacy = await chrome.storage.local.get([...LEGACY_STORAGE_KEYS])
  const dataUrl = legacy[LEGACY_STORAGE_KEYS[0]]
  if (typeof dataUrl !== "string") return null
  const type = legacy[LEGACY_STORAGE_KEYS[1]] === "fullpage" ? "fullpage" : "visible"
  await chrome.storage.local.remove([...LEGACY_STORAGE_KEYS]).catch(() => {})
  return { dataUrl, type }
}

async function currentTabId(): Promise<number | null> {
  try {
    return (await chrome.tabs.getCurrent())?.id ?? null
  } catch {
    return null
  }
}

/**
 * This tab's screenshot: the one it already holds (after a reload), otherwise the
 * pending capture, which it then claims. Also purges screenshots of closed tabs.
 */
async function readCapture(tabId: number | null): Promise<StoredScreenshot | null> {
  if (tabId == null) return readPendingCapture()
  const tabs = await chrome.tabs.query({}).catch(() => [])
  await purgeClosedTabs(tabs.map((t) => t.id).filter((id): id is number => id != null)).catch(() => {})
  const pending = await readPendingCapture()
  if (pending) {
    await claimScreenshot(tabId, pending).catch(() => {})
    return pending
  }
  return loadTabScreenshot(tabId)
}

class Editor {
  private state: EditorState = {
    status: "loading",
    tool: "annotate",
    doc: initialDoc,
    base: null,
    editingId: null,
    hoveredAreaId: null,
    hoveredBlurId: null,
    selectedBlurId: null,
    measure: EMPTY_MEASURE,
    draft: null,
    placements: {},
    cardSizes: {},
    viewScale: 1,
    zoom: null,
    uiScale: 1,
    canUndo: false,
    canRedo: false,
    filename: defaultExportFilename(),
  }
  private listeners = new Set<() => void>()
  private shot: HTMLImageElement | null = null
  private pixels: PixelBuffer | null = null
  private history: DocState[] = []
  private index = -1
  private nextBlurId = 1
  private loadStarted = false
  private tabId: number | null = null
  /** Room around the canvas for cards that don't fit inside it. */
  private margin: Margin = NO_MARGIN
  /** True while an area, pin or card is dragged: the margin waits for the drop. */
  private holdMargin = false

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  getState = () => this.state

  private update(patch: Partial<EditorState>) {
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn()
  }

  private setDoc(doc: DocState, patch: Partial<EditorState> = {}) {
    const base =
      this.shot && doc.mockup !== this.state.doc.mockup
        ? composeBase(this.shot, doc.mockup, this.margin)
        : this.state.base
    this.update({ ...patch, doc, base })
  }

  private get annotations() {
    return this.state.doc.annotations
  }

  private patchAnnotation(id: number, patch: Partial<Annotation>) {
    this.setDoc({
      ...this.state.doc,
      annotations: this.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    })
  }

  /* ——— Loading ——— */

  async load() {
    if (this.loadStarted) return
    this.loadStarted = true
    try {
      this.tabId = await currentTabId()
      const capture = await readCapture(this.tabId)
      if (!capture) {
        this.update({ status: "empty" })
        return
      }
      await this.open(capture.dataUrl)
    } catch (err) {
      console.error("[Snappd] could not load screenshot", err)
      this.update({ status: "error" })
    }
  }

  /** Opens an image the user dropped, pasted or picked, and keeps it for reloads. */
  async openImage(dataUrl: string) {
    this.update({ status: "loading" })
    try {
      await this.open(dataUrl)
      if (this.tabId != null) await claimScreenshot(this.tabId, { dataUrl, type: "visible" }).catch(() => {})
    } catch (err) {
      console.error("[Snappd] could not open image", err)
      this.update({ status: "error" })
    }
  }

  private async open(dataUrl: string) {
    const img = await loadImage(dataUrl)
    await Promise.all([
      document.fonts.load(`700 12px ${FONT_SANS}`),
      document.fonts.load(`400 14px ${FONT_SANS}`),
      document.fonts.load(`500 12px ${FONT_MONO}`),
    ]).catch(() => {})
    this.shot = img
    this.pixels = null
    this.margin = NO_MARGIN
    this.history = [initialDoc]
    this.index = 0
    this.update({
      status: "ready",
      base: composeBase(img, initialDoc.mockup),
      doc: initialDoc,
      editingId: null,
      placements: {},
      zoom: null,
      uiScale: uiScaleFor(img.naturalWidth),
    })
    this.syncHistoryFlags()
  }

  /** True when closing the tab would throw work away. */
  hasWork(): boolean {
    const d = this.state.doc
    return d.annotations.some((a) => a.saved) || d.blurRegions.length > 0 || d.mockup.enabled
  }

  setFilename(filename: string) {
    this.update({ filename })
  }

  /* ——— History ——— */

  private snapshot(): DocState {
    const d = this.state.doc
    return { ...d, annotations: d.annotations.filter((a) => a.saved) }
  }

  commit() {
    const snap = this.snapshot()
    const top = this.history[this.index]
    if (top && JSON.stringify(top) === JSON.stringify(snap)) return
    this.history = [...this.history.slice(0, this.index + 1), snap].slice(-HISTORY_LIMIT)
    this.index = this.history.length - 1
    this.syncHistoryFlags()
  }

  private syncHistoryFlags() {
    this.update({
      canUndo: this.index > 0,
      canRedo: this.index < this.history.length - 1,
    })
  }

  undo() {
    if (this.index <= 0) return
    this.index -= 1
    this.restore(this.history[this.index])
  }

  redo() {
    if (this.index >= this.history.length - 1) return
    this.index += 1
    this.restore(this.history[this.index])
  }

  private restore(doc: DocState) {
    this.setDoc(doc, {
      editingId: null,
      hoveredAreaId: null,
      hoveredBlurId: null,
      selectedBlurId: null,
      draft: null,
      measure: EMPTY_MEASURE,
    })
    this.syncHistoryFlags()
    this.relayoutAll()
  }

  /* ——— Tools ——— */

  setTool(tool: Tool) {
    const s = this.state
    let doc = s.doc
    if (s.editingId != null && tool !== "annotate") {
      doc = { ...doc, annotations: doc.annotations.filter((a) => a.saved) }
    }
    const enableMockup = tool === "mockup" && !doc.mockup.enabled
    if (enableMockup) doc = { ...doc, mockup: { ...doc.mockup, enabled: true } }
    this.setDoc(doc, {
      tool,
      editingId: tool === "annotate" ? s.editingId : null,
      hoveredAreaId: null,
      hoveredBlurId: null,
      selectedBlurId: tool === "blur" ? s.selectedBlurId : null,
      measure: EMPTY_MEASURE,
      draft: null,
    })
    if (enableMockup) this.commit()
    if (enableMockup || doc.annotations !== s.doc.annotations) this.relayoutAll()
  }

  setDraft(draft: Draft | null) {
    this.update({ draft })
  }

  /* ——— Annotations ——— */

  /** The screenshot's own rect (screenshot px): pins and areas stay inside it. */
  private shotRect(): Rect {
    return { x: 0, y: 0, w: this.shot?.naturalWidth ?? 0, h: this.shot?.naturalHeight ?? 0 }
  }

  /** Clamps an area into the screenshot, keeping at least `min` px a side. */
  clampArea(r: Rect, min = 1): Rect {
    const S = this.shotRect()
    const w = Math.max(min, Math.min(r.w, S.w))
    const h = Math.max(min, Math.min(r.h, S.h))
    return {
      x: Math.max(0, Math.min(S.w - w, r.x)),
      y: Math.max(0, Math.min(S.h - h, r.y)),
      w,
      h,
    }
  }

  clampPoint(x: number, y: number) {
    const S = this.shotRect()
    return { x: Math.max(0, Math.min(S.w, x)), y: Math.max(0, Math.min(S.h, y)) }
  }

  /** True when a point lies on the screenshot itself (not the mockup or the margin). */
  onShot(x: number, y: number): boolean {
    const S = this.shotRect()
    return x >= 0 && y >= 0 && x <= S.w && y <= S.h
  }

  addAnnotation(pinX: number, pinY: number, rect: Rect | null) {
    this.endEditing()
    const id = this.annotations.reduce((m, a) => Math.max(m, a.id), 0) + 1
    const r = rect ? this.clampArea(rect) : null
    const pin = r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : this.clampPoint(pinX, pinY)
    const annotation: Annotation = {
      id,
      pinX: pin.x,
      pinY: pin.y,
      category: "UI",
      text: "",
      saved: false,
      rect: r,
      side: null,
      showSize: false,
      color: null,
    }
    this.setDoc({ ...this.state.doc, annotations: [...this.annotations, annotation] }, { editingId: id })
    this.relayoutAll()
  }

  startEditing(id: number) {
    if (this.state.editingId === id) return
    this.endEditing()
    this.update({ editingId: id })
  }

  /** Leaves edit mode; an unsaved (new) annotation is discarded. */
  cancelEditing() {
    this.endEditing()
  }

  private endEditing() {
    const id = this.state.editingId
    if (id == null) return
    const a = this.annotations.find((x) => x.id === id)
    if (a && !a.saved) {
      this.setDoc(
        { ...this.state.doc, annotations: this.annotations.filter((x) => x.id !== id) },
        { editingId: null }
      )
      this.relayoutAll()
    } else {
      this.update({ editingId: null })
    }
  }

  /** Saves the note. With no text and no property there is nothing to keep, so it goes. */
  saveAnnotation(id: number, text: string) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    const trimmed = text.trim()
    if (!hasContent({ ...a, text: trimmed })) {
      this.deleteAnnotation(id)
      return
    }
    this.patchAnnotation(id, { text: trimmed, saved: true })
    this.update({ editingId: null })
    this.commit()
    this.relayoutAll()
  }

  deleteAnnotation(id: number) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    this.setDoc(
      { ...this.state.doc, annotations: this.annotations.filter((x) => x.id !== id) },
      {
        editingId: this.state.editingId === id ? null : this.state.editingId,
        hoveredAreaId: this.state.hoveredAreaId === id ? null : this.state.hoveredAreaId,
      }
    )
    if (a.saved) this.commit()
    this.relayoutAll()
  }

  setCategory(id: number, category: Category) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a || a.category === category) return
    this.patchAnnotation(id, { category })
    if (a.saved) this.commit()
  }

  /** Moves a point annotation's pin (clamped to the screenshot). */
  movePin(id: number, x: number, y: number) {
    const p = this.clampPoint(x, y)
    this.patchAnnotation(id, { pinX: p.x, pinY: p.y })
    this.relayoutAll()
  }

  endPinDrag(id: number, moved: boolean) {
    const a = this.annotations.find((x) => x.id === id)
    if (moved && a?.saved) this.commit()
  }

  /** Moves or resizes an area (live; `endAreaEdit` records it). */
  setArea(id: number, rect: Rect) {
    const r = this.clampArea(rect)
    this.patchAnnotation(id, { rect: r, pinX: r.x + r.w / 2, pinY: r.y + r.h / 2 })
    this.relayoutAll()
  }

  endAreaEdit(id: number, changed: boolean) {
    const a = this.annotations.find((x) => x.id === id)
    if (changed && a?.saved) this.commit()
  }

  /** Arrow-key nudge for the selected annotation's area or pin. */
  nudge(id: number, dx: number, dy: number) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    if (a.rect) this.setArea(id, { ...a.rect, x: a.rect.x + dx, y: a.rect.y + dy })
    else this.movePin(id, a.pinX + dx, a.pinY + dy)
    if (a.saved) this.commit()
  }

  /** Pins a card to one side of its anchor, or back to automatic with null. */
  setCardSide(id: number, side: CardSide | null, commit = true) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    if (a.side !== side) {
      this.patchAnnotation(id, { side })
      this.relayoutAll()
    }
    if (commit && a.saved) this.commit()
  }

  /** Shows or hides the area's size in its card. */
  toggleSize(id: number) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a?.rect) return
    this.patchAnnotation(id, { showSize: !a.showSize })
    if (a.saved) this.commit()
  }

  /** Sets the colour shown in the card; null removes it. */
  setColor(id: number, color: string | null) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a || a.color === color) return
    this.patchAnnotation(id, { color })
    if (a.saved) this.commit()
  }

  /** A starting colour for a note: the area's most common colour, or the pixel under the pin. */
  sampleColor(id: number): string | null {
    const a = this.annotations.find((x) => x.id === id)
    if (!a || !this.shot) return null
    this.pixels ??= new PixelBuffer(this.shot)
    return a.rect ? this.pixels.dominantColor(a.rect) : this.pixels.colorAt(a.pinX, a.pinY)
  }

  /** Pin centre (screenshot px). */
  pinOf(a: Annotation) {
    return pinOf(a, this.state.placements[a.id], PIN_RING_R * this.state.uiScale)
  }

  pinAt(x: number, y: number, hitDist: number): Annotation | null {
    const list = this.annotations
    for (let i = list.length - 1; i >= 0; i--) {
      const p = this.pinOf(list[i])
      if (Math.hypot(x - p.x, y - p.y) <= hitDist) return list[i]
    }
    return null
  }

  /** The smallest area under a point, so nested areas can each be picked. */
  areaAt(x: number, y: number): Annotation | null {
    const slop = AREA_HIT_SLOP * this.state.uiScale
    let best: Annotation | null = null
    for (const a of this.annotations) {
      const r = a.rect
      if (!r) continue
      if (x < r.x - slop || y < r.y - slop || x > r.x + r.w + slop || y > r.y + r.h + slop) continue
      if (!best || r.w * r.h < best.rect!.w * best.rect!.h) best = a
    }
    return best
  }

  setHoveredArea(id: number | null) {
    if (this.state.hoveredAreaId !== id) this.update({ hoveredAreaId: id })
  }

  /* ——— Card layout ——— */

  reportCardSize(id: number, w: number, h: number) {
    const prev = this.state.cardSizes[id]
    if (prev && prev.w === w && prev.h === h) return
    this.update({ cardSizes: { ...this.state.cardSizes, [id]: { w, h } } })
    this.relayoutAll()
  }

  forgetCard(id: number) {
    if (!(id in this.state.cardSizes) && !(id in this.state.placements)) return
    const cardSizes = { ...this.state.cardSizes }
    const placements = { ...this.state.placements }
    delete cardSizes[id]
    delete placements[id]
    this.update({ cardSizes, placements })
  }

  /** Zoom to an absolute scale, or null to fit. */
  setZoom(zoom: number | null) {
    const z = zoom == null ? null : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom))
    if (z !== this.state.zoom) this.update({ zoom: z })
  }

  zoomBy(factor: number) {
    this.setZoom((this.state.zoom ?? this.state.viewScale) * factor)
  }

  setViewScale(viewScale: number) {
    if (!Number.isFinite(viewScale) || viewScale <= 0) return
    if (Math.abs(viewScale - this.state.viewScale) < 1e-4) return
    this.update({ viewScale })
  }

  private cardSize(id: number) {
    const u = this.state.uiScale
    const size = this.state.cardSizes[id] ?? { w: CARD_WIDTH, h: CARD_FALLBACK_HEIGHT }
    return { w: size.w * u, h: size.h * u }
  }

  /** Card rect on the canvas (canvas px), from its placement and reported size. */
  cardRect(a: Annotation, placements = this.state.placements): CardRect | null {
    const p = placements[a.id]
    const base = this.state.base
    if (!p || !base) return null
    const { w, h } = this.cardSize(a.id)
    return { left: p.x + base.originX, top: p.y + base.originY, width: w, height: h }
  }

  /**
   * Where cards may sit without a margin (screenshot px): the screenshot, or the
   * whole mockup when one is on. Doesn't depend on the margin, so placing cards
   * and sizing the margin can't feed back into each other.
   */
  private contentBox(): Rect {
    const shot = this.shot
    if (!shot) return { x: 0, y: 0, w: 0, h: 0 }
    const m = this.state.doc.mockup
    if (!m.enabled) return this.shotRect()
    const l = computeMockupLayout(m, shot.naturalWidth, shot.naturalHeight, uiScaleFor(shot.naturalWidth))
    return { x: -l.originX, y: -l.originY, w: l.totalW, h: l.totalH }
  }

  /** Places every card, then grows or shrinks the margin to fit them. */
  relayoutAll() {
    const u = this.state.uiScale
    const prev = this.state.placements
    const items: PlaceItem[] = this.annotations.map((a) => {
      const { w, h } = this.cardSize(a.id)
      return {
        id: a.id,
        anchor: a.rect ?? { x: a.pinX, y: a.pinY, w: 0, h: 0 },
        isArea: a.rect != null,
        w,
        h,
        side: a.side,
        prevSide: prev[a.id]?.side,
      }
    })
    const bounds = this.contentBox()
    const ring = PIN_RING_R * u
    const gap = CARD_GAP * u
    const placements = placeAll(items, { bounds, ring, gap })
    if (!samePlacements(prev, placements)) this.update({ placements })

    const occupied: Rect[] = []
    for (const item of items) {
      const p = placements[item.id]
      occupied.push({ x: p.x, y: p.y, w: item.w, h: item.h }, pinBox(p.pinX, p.pinY, ring))
    }
    this.setMargin(marginFor(occupied, bounds, gap, space(1) * u))
  }

  /**
   * Holds the margin still during a drag. Resizing the canvas mid-drag would shift
   * (or, at Fit, rescale) everything under the pointer; it updates once on drop.
   */
  beginDrag() {
    this.holdMargin = true
  }

  endDrag() {
    if (!this.holdMargin) return
    this.holdMargin = false
    this.relayoutAll()
  }

  private setMargin(margin: Margin) {
    if (this.holdMargin || sameMargin(margin, this.margin)) return
    this.margin = margin
    if (this.shot) this.update({ base: composeBase(this.shot, this.state.doc.mockup, margin) })
  }

  /* ——— Blur ——— */

  blurAt(x: number, y: number) {
    const list = this.state.doc.blurRegions
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i]
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r
    }
    return null
  }

  addBlur(rect: Rect) {
    const region = { id: this.nextBlurId++, ...rect }
    this.setDoc({ ...this.state.doc, blurRegions: [...this.state.doc.blurRegions, region] })
    this.commit()
  }

  updateBlur(id: number, rect: Rect) {
    this.setDoc({
      ...this.state.doc,
      blurRegions: this.state.doc.blurRegions.map((b) => (b.id === id ? { ...b, ...rect } : b)),
    })
  }

  removeBlur(id: number) {
    this.setDoc(
      { ...this.state.doc, blurRegions: this.state.doc.blurRegions.filter((b) => b.id !== id) },
      {
        hoveredBlurId: this.state.hoveredBlurId === id ? null : this.state.hoveredBlurId,
        selectedBlurId: this.state.selectedBlurId === id ? null : this.state.selectedBlurId,
      }
    )
    this.commit()
  }

  removeAllBlur() {
    if (this.state.doc.blurRegions.length === 0) return
    this.setDoc(
      { ...this.state.doc, blurRegions: [] },
      { hoveredBlurId: null, selectedBlurId: null }
    )
    this.commit()
  }

  setHoveredBlur(id: number | null) {
    if (this.state.hoveredBlurId !== id) this.update({ hoveredBlurId: id })
  }

  selectBlur(id: number | null) {
    if (this.state.selectedBlurId !== id) this.update({ selectedBlurId: id })
  }

  setBlurIntensity(value: number, commit: boolean) {
    const blurIntensity = clampBlur(value)
    if (blurIntensity !== this.state.doc.blurIntensity) {
      this.setDoc({ ...this.state.doc, blurIntensity })
    }
    if (commit) this.commit()
  }

  /* ——— Measure ——— */

  regionAt(x: number, y: number): Rect | null {
    if (!this.shot) return null
    this.pixels ??= new PixelBuffer(this.shot)
    return this.pixels.regionAt(x, y)
  }

  setMeasure(patch: Partial<MeasureState>) {
    const m = this.state.measure
    if (Object.entries(patch).every(([k, v]) => m[k as keyof MeasureState] === v)) return
    this.update({ measure: { ...m, ...patch } })
  }

  resetMeasure() {
    this.update({ measure: EMPTY_MEASURE })
  }

  /* ——— Mockup ——— */

  setMockup(patch: Partial<MockupState>, commit = true) {
    const mockup = { ...this.state.doc.mockup, ...patch, enabled: true }
    this.setDoc({ ...this.state.doc, mockup })
    this.relayoutAll()
    if (commit) this.commit()
  }

  resetMockup() {
    this.setDoc({ ...this.state.doc, mockup: DEFAULT_MOCKUP })
    this.relayoutAll()
    this.commit()
  }

  /* ——— Export ——— */

  exportCanvas(): HTMLCanvasElement | null {
    const { base, doc, placements, uiScale } = this.state
    if (!base) return null
    const rects: Record<number, CardRect> = {}
    for (const a of doc.annotations) {
      const r = this.cardRect(a)
      if (r) rects[a.id] = r
    }
    return buildExportCanvas(base, doc, placements, rects, uiScale)
  }
}

function samePlacements(a: Record<number, CardPlacement>, b: Record<number, CardPlacement>) {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => {
    const p = a[+k]
    const q = b[+k]
    return (
      q != null &&
      p.side === q.side &&
      Math.abs(p.x - q.x) < 0.5 &&
      Math.abs(p.y - q.y) < 0.5 &&
      Math.abs(p.pinX - q.pinX) < 0.5 &&
      Math.abs(p.pinY - q.pinY) < 0.5
    )
  })
}

export const editor = new Editor()

/** Subscribe to one slice of editor state. Selectors must return stored values, not new objects. */
export function useEditor<T>(selector: (s: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => selector(editor.getState()))
}
