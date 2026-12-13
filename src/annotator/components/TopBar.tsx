import { CircleHelp, Copy, Download, Redo2, Undo2 } from "lucide-react"
import { toast } from "sonner"

import { Logo } from "@/components/Logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { sanitizeFilename } from "@/lib/filename"
import { FEEDBACK_FORM_URL } from "../constants"
import { editor, useEditor } from "../editor"

const isMac = navigator.platform.toUpperCase().includes("MAC")
const MOD = isMac ? "⌘" : "Ctrl"

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png")
  )
}

async function downloadPng() {
  const canvas = editor.exportCanvas()
  if (!canvas) return
  const url = URL.createObjectURL(await toBlob(canvas))
  const a = document.createElement("a")
  a.href = url
  a.download = `${sanitizeFilename(editor.getState().filename)}.png`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

async function copyPng() {
  try {
    const canvas = editor.exportCanvas()
    if (!canvas) return
    const blob = await toBlob(canvas)
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
    toast.success("Copied to clipboard")
  } catch (err) {
    console.error(err)
    toast.error("Copy failed")
  }
}

function TopDivider() {
  return <Separator orientation="vertical" className="mx-2 data-vertical:h-6 data-vertical:self-center" />
}

function IconAction({
  label,
  shortcut,
  ...props
}: React.ComponentProps<typeof Button> & { label: string; shortcut?: string[] }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <Button variant="ghost" size="icon-sm" aria-label={label} className="text-muted-foreground" {...props} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        {shortcut && (
          <KbdGroup>
            {shortcut.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </KbdGroup>
        )}
      </TooltipContent>
    </Tooltip>
  )
}

export function TopBar() {
  const filename = useEditor((s) => s.filename)
  const canUndo = useEditor((s) => s.canUndo)
  const canRedo = useEditor((s) => s.canRedo)
  const ready = useEditor((s) => s.status === "ready")

  return (
    <header className="flex h-14 shrink-0 items-center border-b bg-background px-4">
      <div className="flex items-center gap-2">
        <Logo className="size-6" />
        <span className="text-sm font-semibold tracking-tight">Snappd</span>
      </div>
      <TopDivider />
      <Input
        value={filename}
        spellCheck={false}
        aria-label="Export filename"
        className="h-8 w-40 truncate border-transparent bg-transparent shadow-none hover:border-input focus-visible:border-ring md:text-sm dark:bg-transparent"
        onChange={(e) => editor.setFilename(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur()
        }}
      />
      <TopDivider />
      <div className="flex items-center gap-1">
        <IconAction label="Undo" shortcut={[MOD, "Z"]} disabled={!canUndo} onClick={() => editor.undo()}>
          <Undo2 />
        </IconAction>
        <IconAction label="Redo" shortcut={[MOD, "⇧", "Z"]} disabled={!canRedo} onClick={() => editor.redo()}>
          <Redo2 />
        </IconAction>
      </div>

      <div className="flex-1" />

      <IconAction label="Help & feedback" onClick={() => window.open(FEEDBACK_FORM_URL, "_blank", "noopener")}>
        <CircleHelp />
      </IconAction>
      <TopDivider />
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" disabled={!ready} onClick={copyPng}>
          <Copy />
          Copy
        </Button>
        <Button size="sm" disabled={!ready} onClick={downloadPng}>
          <Download />
          Download PNG
        </Button>
      </div>
    </header>
  )
}
