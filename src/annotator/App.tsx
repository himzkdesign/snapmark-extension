import { useEffect } from "react"
import { ImageOff, TriangleAlert } from "lucide-react"

import { Toaster } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { CanvasStage } from "./components/CanvasStage"
import { ToolSidebar } from "./components/ToolSidebar"
import { TopBar } from "./components/TopBar"
import { editor, useEditor } from "./editor"
import { useShortcuts } from "./useShortcuts"

function StatusPanel({ status }: { status: "loading" | "empty" | "error" }) {
  if (status === "loading") {
    return (
      <div className="flex flex-1 items-center justify-center bg-canvas">
        <Spinner className="size-6 text-muted-foreground" />
      </div>
    )
  }
  const Icon = status === "empty" ? ImageOff : TriangleAlert
  return (
    <div className="flex flex-1 items-center justify-center bg-canvas p-10">
      <div className="flex max-w-80 flex-col items-center gap-4 text-center">
        <div className="flex size-12 items-center justify-center rounded-xl border bg-background shadow-sm">
          <Icon className="size-6 text-muted-foreground" />
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-base font-semibold">
            {status === "empty" ? "No screenshot found" : "Could not load screenshot"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {status === "empty"
              ? "Capture a page from the Snappd popup to start annotating."
              : "Something went wrong reading the capture. Try capturing again."}
          </p>
        </div>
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

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <ToolSidebar />
          {status === "ready" ? <CanvasStage /> : <StatusPanel status={status} />}
        </div>
      </div>
      <Toaster position="bottom-center" />
    </TooltipProvider>
  )
}
