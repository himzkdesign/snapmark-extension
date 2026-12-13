import { toast } from "sonner"

import { sanitizeFilename } from "@/lib/filename"
import { editor } from "./editor"

export type ExportFormat = "png" | "jpg"

function toBlob(canvas: HTMLCanvasElement, format: ExportFormat = "png"): Promise<Blob> {
  const type = format === "jpg" ? "image/jpeg" : "image/png"
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), type, 0.92)
  )
}

export async function downloadPng() {
  return downloadImage("png")
}

export async function downloadImage(format: ExportFormat) {
  if (editor.getState().status !== "ready") return
  try {
    const canvas = editor.exportCanvas()
    if (!canvas) return
    const url = URL.createObjectURL(await toBlob(canvas, format))
    const a = document.createElement("a")
    a.href = url
    a.download = `${sanitizeFilename(editor.getState().filename)}.${format}`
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
