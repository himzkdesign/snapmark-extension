import { toast } from "sonner"

import { sanitizeFilename } from "@/lib/filename"
import { editor } from "./editor"

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png")
  )
}

export async function downloadPng() {
  if (editor.getState().status !== "ready") return
  try {
    const canvas = editor.exportCanvas()
    if (!canvas) return
    const url = URL.createObjectURL(await toBlob(canvas))
    const a = document.createElement("a")
    a.href = url
    a.download = `${sanitizeFilename(editor.getState().filename)}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  } catch (err) {
    console.error(err)
    toast.error("Download failed. Try again.")
  }
}

export async function copyPng() {
  if (editor.getState().status !== "ready") return
  try {
    const canvas = editor.exportCanvas()
    if (!canvas) return
    // Pass a promise so the clipboard write starts inside the user gesture.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob(canvas) })])
    toast.success("Copied to clipboard")
  } catch (err) {
    console.error(err)
    toast.error("Copy failed. Try again.")
  }
}
