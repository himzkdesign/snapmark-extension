import { useEffect } from "react"

import { editor } from "./editor"
import { copyPng, downloadPng } from "./exportActions"
import type { Tool } from "./types"

const TOOL_KEYS: Record<string, Tool> = { h: "hand", a: "annotate", b: "blur", d: "measure", m: "mockup" }

/** True when the key press belongs to a text field or an open menu, not the canvas. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true
  return !!target.closest('[role="menu"], [role="listbox"], [role="dialog"]')
}

export function useShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase()
      const mod = e.metaKey || e.ctrlKey
      // ⌘S downloads from anywhere, even while typing, instead of saving the page.
      if (mod && key === "s" && !e.shiftKey) {
        e.preventDefault()
        void downloadPng()
        return
      }
      // Zoom: ⌘+ / ⌘− / ⌘0 (instead of zooming the whole page).
      if (mod && (key === "=" || key === "+")) {
        e.preventDefault()
        editor.zoomBy(1.25)
        return
      }
      if (mod && (key === "-" || key === "_")) {
        e.preventDefault()
        editor.zoomBy(1 / 1.25)
        return
      }
      if (mod && key === "0") {
        e.preventDefault()
        editor.setZoom(null)
        return
      }
      if (isTypingTarget(e.target)) return

      if (mod && key === "z") {
        e.preventDefault()
        if (e.shiftKey) editor.redo()
        else editor.undo()
        return
      }
      // ⌘C copies the image, unless the user selected text to copy.
      if (mod && key === "c" && !e.shiftKey && !window.getSelection()?.toString()) {
        e.preventDefault()
        void copyPng()
        return
      }
      if (mod && key === "y") {
        e.preventDefault()
        editor.redo()
        return
      }
      if (mod || e.altKey) return

      const tool = TOOL_KEYS[key]
      if (tool) {
        e.preventDefault()
        editor.setTool(tool)
        return
      }

      const s = editor.getState()
      if (e.key === "Escape") {
        if (s.tool === "annotate") editor.cancelEditing()
        else if (s.tool === "blur") editor.selectBlur(null)
        else if (s.tool === "measure") editor.resetMeasure()
        return
      }
      if ((e.key === "Delete" || e.key === "Backspace") && s.tool === "blur" && s.selectedBlurId != null) {
        e.preventDefault()
        editor.removeBlur(s.selectedBlurId)
        return
      }
      // The open note (outside its text field): Delete removes it, arrows nudge it (Shift: 10px).
      if (s.tool === "annotate" && s.editingId != null) {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault()
          editor.deleteAnnotation(s.editingId)
          return
        }
        const step = e.shiftKey ? 10 : 1
        const delta: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, -step],
          ArrowDown: [0, step],
        }
        const d = delta[e.key]
        if (d) {
          e.preventDefault()
          editor.nudge(s.editingId, d[0], d[1])
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
