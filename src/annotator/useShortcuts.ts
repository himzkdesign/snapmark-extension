import { useEffect } from "react"

import { editor } from "./editor"
import type { Tool } from "./types"

const TOOL_KEYS: Record<string, Tool> = { v: "select", a: "annotate", b: "blur", d: "measure", m: "mockup" }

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
      if (isTypingTarget(e.target)) return
      const key = e.key.toLowerCase()
      const mod = e.metaKey || e.ctrlKey

      if (mod && key === "z") {
        e.preventDefault()
        if (e.shiftKey) editor.redo()
        else editor.undo()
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
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
