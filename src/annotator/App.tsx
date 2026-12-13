import { useEffect, useRef, useState } from "react"
import { ImagePlus, TriangleAlert } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Toaster } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { CanvasStage } from "./components/CanvasStage"
import { Inspector, ToolSidebar } from "./components/ToolSidebar"
import { TopBar } from "./components/TopBar"
import { editor, useEditor } from "./editor"
import { useShortcuts } from "./useShortcuts"

const isMac = navigator.platform.toUpperCase().includes("MAC")

function readImage(file: File | null | undefined) {
  if (!file) return
  if (!file.type.startsWith("image/")) {
    toast.error("That file isn't an image. Try a PNG, JPG or WebP.")
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === "string") void editor.openImage(reader.result)
  }
  reader.onerror = () => toast.error("Could not read that file.")
  reader.readAsDataURL(file)
}

/** Shown when there is no capture: open an image by dropping, pasting or choosing one. */
function StartPanel({ status }: { status: "empty" | "error" }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"))
      if (item) readImage(item.getAsFile())
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [])

  const Icon = status === "error" ? TriangleAlert : ImagePlus
  return (
    <div
      className="flex flex-1 items-center justify-center p-8"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        readImage(e.dataTransfer.files[0])
      }}
    >
      <div
        className={cn(
          "flex w-full max-w-md animate-in flex-col items-center gap-6 rounded-3xl border-2 border-dashed border-border bg-background p-10 text-center shadow-sm transition-colors duration-300 fade-in-0 zoom-in-95",
          over && "border-foreground/40 bg-muted"
        )}
      >
        <div className="flex size-12 items-center justify-center rounded-2xl bg-muted">
          <Icon className="size-6 text-muted-foreground" />
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-lg font-semibold tracking-tight">
            {status === "error" ? "Could not load the screenshot" : "Nothing to annotate yet"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {status === "error"
              ? "Capture the page again from the Snappd button, or open an image instead."
              : "Capture a page with the Snappd button in your toolbar, or drop an image here."}
          </p>
        </div>
        <div className="flex flex-col items-center gap-2">
          <Button onClick={() => input.current?.click()}>
            <ImagePlus />
            Choose an image
          </Button>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            or paste one with
            <KbdGroup>
              <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
              <Kbd>V</Kbd>
            </KbdGroup>
          </p>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            readImage(e.target.files?.[0])
            e.target.value = ""
          }}
        />
      </div>
    </div>
  )
}

export function App() {
  const status = useEditor((s) => s.status)
  useShortcuts()

  useEffect(() => {
    void editor.load()
  }, [])

  // Warn before closing the tab when there are notes, blurs or a mockup to lose.
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!editor.hasWork()) return
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [])

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        <TopBar />
        <div className="flex min-h-0 flex-1 gap-4 bg-dots p-4">
          <ToolSidebar />
          {status === "ready" ? (
            <CanvasStage />
          ) : status === "loading" ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner className="size-6 text-muted-foreground" />
            </div>
          ) : (
            <StartPanel status={status} />
          )}
          {status === "ready" && <Inspector />}
        </div>
      </div>
      <Toaster position="bottom-center" />
    </TooltipProvider>
  )
}
