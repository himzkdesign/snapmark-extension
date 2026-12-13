/**
 * Annotator state store. One instance per page; React subscribes via `useEditor`.
 * All updates are immutable so React can compare by reference.
 */
import { useSyncExternalStore } from "react"

import {
  clearScreenshot,
  LEGACY_STORAGE_KEYS,
  loadScreenshot,
  saveScreenshot,
  type StoredScreenshot,
} from "@/lib/screenshot-idb"
import { defaultExportFilename } from "@/lib/filename"
import {
  BLUR_DEFAULT,
  BLUR_MAX,
  BLUR_MIN,
  CARD_FALLBACK_HEIGHT,
  CARD_GAP,
  CARD_WIDTH,
  DEFAULT_MOCKUP,
  PIN_RING_R,
} from "./constants"
import { placeCard } from "./layout"
import { PixelBuffer } from "./measure"
import { buildExportCanvas, composeBase, FONT_MONO, FONT_SANS, type CardRect } from "./render"
import type {
  Annotation,
  BaseLayer,
  CardPlacement,
  Category,
  DocState,
  Draft,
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
  hoveredBlurId: number | null
  selectedBlurId: number | null
  measure: MeasureState
  draft: Draft | null
  /** Card position relative to its pin (canvas px). */
  placements: Record<number, CardPlacement>
  /** Rendered card size (CSS px), reported by each card. */
  cardSizes: Record<number, { w: number; h: number }>
  /** On-screen CSS px per canvas px. */
  viewScale: number
  canUndo: boolean
  canRedo: boolean
  filename: string
}

const HISTORY_LIMIT = 100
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

async function readCapture(): Promise<StoredScreenshot | null> {
  const row = await loadScreenshot()
  if (row) return row
  // v1 builds handed screenshots over through chrome.storage.local.
  const legacy = await chrome.storage.local.get([...LEGACY_STORAGE_KEYS])
  const dataUrl = legacy[LEGACY_STORAGE_KEYS[0]]
  if (typeof dataUrl !== "string") return null
  const type = legacy[LEGACY_STORAGE_KEYS[1]] === "fullpage" ? "fullpage" : "visible"
  await chrome.storage.local.remove([...LEGACY_STORAGE_KEYS]).catch(() => {})
  await saveScreenshot(dataUrl, type).catch(() => {})
  return { dataUrl, type }
}

class Editor {
  private state: EditorState = {
    status: "loading",
    tool: "annotate",
    doc: initialDoc,
    base: null,
    editingId: null,
    hoveredBlurId: null,
    selectedBlurId: null,
    measure: EMPTY_MEASURE,
    draft: null,
    placements: {},
    cardSizes: {},
    viewScale: 1,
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
        ? composeBase(this.shot, doc.mockup)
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
      const capture = await readCapture()
      if (!capture) {
        this.update({ status: "empty" })
        return
      }
      await clearScreenshot().catch(() => {})
      const img = await loadImage(capture.dataUrl)
      await Promise.all([
        document.fonts.load(`700 12px ${FONT_SANS}`),
        document.fonts.load(`400 14px ${FONT_SANS}`),
        document.fonts.load(`500 12px ${FONT_MONO}`),
      ]).catch(() => {})
      this.shot = img
      const base = composeBase(img, initialDoc.mockup)
      this.history = [initialDoc]
      this.index = 0
      this.update({ status: "ready", base, doc: initialDoc })
    } catch (err) {
      console.error("[Snappd] could not load screenshot", err)
      this.update({ status: "error" })
    }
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
      hoveredBlurId: null,
      selectedBlurId: tool === "blur" ? s.selectedBlurId : null,
      measure: EMPTY_MEASURE,
      draft: null,
    })
    if (enableMockup) {
      this.commit()
      this.relayoutAll()
    }
  }

  setDraft(draft: Draft | null) {
    this.update({ draft })
  }

  /* ——— Annotations ——— */

  addAnnotation(pinX: number, pinY: number, rect: Rect | null) {
    this.endEditing()
    const id = this.annotations.reduce((m, a) => Math.max(m, a.id), 0) + 1
    const annotation: Annotation = { id, pinX, pinY, category: "UI", text: "", saved: false, rect }
    this.setDoc({ ...this.state.doc, annotations: [...this.annotations, annotation] }, { editingId: id })
    this.relayoutCard(id)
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
    } else {
      this.update({ editingId: null })
    }
  }

  saveAnnotation(id: number, text: string) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    const trimmed = text.trim()
    if (!trimmed) {
      this.deleteAnnotation(id)
      return
    }
    this.patchAnnotation(id, { text: trimmed, saved: true })
    this.update({ editingId: null })
    this.commit()
    this.relayoutCard(id)
  }

  deleteAnnotation(id: number) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    this.setDoc(
      { ...this.state.doc, annotations: this.annotations.filter((x) => x.id !== id) },
      { editingId: this.state.editingId === id ? null : this.state.editingId }
    )
    if (a.saved) this.commit()
  }

  setCategory(id: number, category: Category) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a || a.category === category) return
    this.patchAnnotation(id, { category })
    if (a.saved) this.commit()
  }

  movePin(id: number, x: number, y: number) {
    this.patchAnnotation(id, { pinX: x, pinY: y })
    this.relayoutCard(id)
  }

  endPinDrag(id: number, moved: boolean) {
    const a = this.annotations.find((x) => x.id === id)
    if (moved && a?.saved) this.commit()
  }

  pinAt(x: number, y: number, hitDist: number): Annotation | null {
    const list = this.annotations
    for (let i = list.length - 1; i >= 0; i--) {
      if (Math.hypot(x - list[i].pinX, y - list[i].pinY) <= hitDist) return list[i]
    }
    return null
  }

  /* ——— Card layout ——— */

  reportCardSize(id: number, w: number, h: number) {
    const prev = this.state.cardSizes[id]
    if (prev && prev.w === w && prev.h === h) return
    this.update({ cardSizes: { ...this.state.cardSizes, [id]: { w, h } } })
    this.relayoutCard(id)
  }

  forgetCard(id: number) {
    if (!(id in this.state.cardSizes) && !(id in this.state.placements)) return
    const cardSizes = { ...this.state.cardSizes }
    const placements = { ...this.state.placements }
    delete cardSizes[id]
    delete placements[id]
    this.update({ cardSizes, placements })
  }

  setViewScale(viewScale: number) {
    if (!Number.isFinite(viewScale) || viewScale <= 0) return
    if (Math.abs(viewScale - this.state.viewScale) < 1e-4) return
    this.update({ viewScale })
    this.relayoutAll()
  }

  /** Card rect on the canvas (canvas px), from its placement and reported size. */
  cardRect(a: Annotation, placements = this.state.placements): CardRect | null {
    const p = placements[a.id]
    const base = this.state.base
    if (!p || !base) return null
    const vs = this.state.viewScale || 1
    const size = this.state.cardSizes[a.id] ?? { w: CARD_WIDTH, h: CARD_FALLBACK_HEIGHT }
    return {
      left: a.pinX + base.originX + p.dx,
      top: a.pinY + base.originY + p.dy,
      width: size.w / vs,
      height: size.h / vs,
    }
  }

  private computePlacement(a: Annotation, placements: Record<number, CardPlacement>): CardPlacement | null {
    const base = this.state.base
    if (!base) return null
    const vs = this.state.viewScale || 1
    const size = this.state.cardSizes[a.id] ?? { w: CARD_WIDTH, h: CARD_FALLBACK_HEIGHT }
    const others = this.annotations
      .filter((o) => o.id !== a.id)
      .map((o) => this.cardRect(o, placements))
      .filter((r): r is CardRect => r !== null)
    return placeCard({
      pinX: a.pinX + base.originX,
      pinY: a.pinY + base.originY,
      width: size.w / vs,
      height: size.h / vs,
      canvasW: base.width,
      canvasH: base.height,
      pinGap: PIN_RING_R + CARD_GAP / vs,
      gap: CARD_GAP / vs,
      others,
    })
  }

  private relayoutCard(id: number) {
    const a = this.annotations.find((x) => x.id === id)
    if (!a) return
    const p = this.computePlacement(a, this.state.placements)
    if (!p) return
    const prev = this.state.placements[id]
    if (prev && prev.side === p.side && Math.abs(prev.dx - p.dx) < 0.5 && Math.abs(prev.dy - p.dy) < 0.5) return
    this.update({ placements: { ...this.state.placements, [id]: p } })
  }

  relayoutAll() {
    const placements: Record<number, CardPlacement> = {}
    for (const a of this.annotations) {
      const p = this.computePlacement(a, placements)
      if (p) placements[a.id] = p
    }
    this.update({ placements })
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
    const { base, doc, placements, viewScale } = this.state
    if (!base) return null
    const rects: Record<number, CardRect> = {}
    for (const a of doc.annotations) {
      const r = this.cardRect(a)
      if (r) rects[a.id] = r
    }
    return buildExportCanvas(base, doc, placements, rects, 1 / (viewScale || 1))
  }
}

export const editor = new Editor()

/** Subscribe to one slice of editor state. Selectors must return stored values, not new objects. */
export function useEditor<T>(selector: (s: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => selector(editor.getState()))
}
