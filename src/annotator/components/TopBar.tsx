import { ChevronDown, Copy, Download, FileImage, MessageSquareText, Redo2, Undo2 } from "lucide-react"

import { Logo } from "@/components/Logo"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { FEEDBACK_FORM_URL } from "../constants"
import { editor, useEditor } from "../editor"
import { copyPng, downloadImage, downloadPng } from "../exportActions"

const isMac = navigator.platform.toUpperCase().includes("MAC")
const MOD = isMac ? "⌘" : "Ctrl"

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

function ShortcutButton({
  label,
  shortcut,
  ...props
}: React.ComponentProps<typeof Button> & { label: string; shortcut: string[] }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <Button size="sm" {...props} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label}
        <KbdGroup>
          {shortcut.map((k) => (
            <Kbd key={k}>{k}</Kbd>
          ))}
        </KbdGroup>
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
      <Tooltip>
        <TooltipTrigger asChild>
          <label className="group flex h-8 items-center rounded-lg border border-transparent pr-2 hover:border-input focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
            <Input
              value={filename}
              spellCheck={false}
              aria-label="File name"
              placeholder="File name"
              className="h-8 max-w-64 min-w-24 truncate border-0 bg-transparent pr-0 shadow-none [field-sizing:content] focus-visible:ring-0 md:text-sm dark:bg-transparent"
              onChange={(e) => editor.setFilename(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur()
              }}
            />
            <span className="text-sm text-muted-foreground">.png</span>
          </label>
        </TooltipTrigger>
        <TooltipContent side="bottom">Rename the exported file</TooltipContent>
      </Tooltip>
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

      <IconAction label="Send feedback" onClick={() => window.open(FEEDBACK_FORM_URL, "_blank", "noopener")}>
        <MessageSquareText />
      </IconAction>
      <TopDivider />
      <div className="flex items-center gap-2">
        <ShortcutButton variant="ghost" disabled={!ready} onClick={copyPng} label="Copy image" shortcut={[MOD, "C"]}>
          <Copy />
          Copy
        </ShortcutButton>
        <div className="flex items-center">
          <ShortcutButton
            disabled={!ready}
            onClick={downloadPng}
            label="Download PNG"
            shortcut={[MOD, "S"]}
            className="rounded-r-none pr-2"
          >
            <Download />
            Download
          </ShortcutButton>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                disabled={!ready}
                aria-label="More export options"
                className="w-8 rounded-l-none border-l border-primary-foreground/20"
              >
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Export as</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => void downloadImage("png")}>
                <FileImage />
                PNG
                <DropdownMenuShortcut>{MOD}S</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void downloadImage("jpg")}>
                <FileImage />
                JPG
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void copyPng()}>
                <Copy />
                Copy to clipboard
                <DropdownMenuShortcut>{MOD}C</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
