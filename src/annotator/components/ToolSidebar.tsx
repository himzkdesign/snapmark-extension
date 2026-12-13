import { Blend, CircleFadingPlus, MonitorSmartphone, Ruler, type LucideIcon } from "lucide-react"

import { Kbd } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { TOOL_SHORTCUTS } from "../constants"
import { editor, useEditor } from "../editor"
import type { Tool } from "../types"
import { AnnotatePanel, BlurPanel, MeasurePanel, MockupPanel } from "./ToolPanels"

export const TOOLS: { id: Tool; label: string; icon: LucideIcon; panel: React.FC }[] = [
  { id: "annotate", label: "Annotate", icon: CircleFadingPlus, panel: AnnotatePanel },
  { id: "blur", label: "Blur", icon: Blend, panel: BlurPanel },
  { id: "measure", label: "Measure", icon: Ruler, panel: MeasurePanel },
  { id: "mockup", label: "Mockup", icon: MonitorSmartphone, panel: MockupPanel },
]

const ITEM = 64 // px, h-16: 40px icon tile + 4px gap + 16px label, centred
const GAP = 8 // px, gap-2
const TILE_TOP = (ITEM - 60) / 2 // where the icon tile starts inside an item

/**
 * Floating tool rail, Canva-style: each tool is an icon tile with its label below.
 * Hover tints the tile; the selected tool's tile is solid ink (a highlight that
 * slides between tools) and its label turns dark and bold.
 */
export function ToolSidebar() {
  const current = useEditor((s) => s.tool)
  const ready = useEditor((s) => s.status === "ready")
  const index = Math.max(0, TOOLS.findIndex((t) => t.id === current))

  return (
    <nav
      aria-label="Tools"
      className="relative z-20 flex w-22 shrink-0 flex-col gap-2 self-start rounded-2xl bg-background p-2 shadow-sm ring-1 ring-foreground/5"
    >
      {ready && (
        <span
          aria-hidden
          className="absolute top-2 left-1/2 size-10 rounded-xl bg-selected shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1.2)]"
          style={{ transform: `translate(-50%, ${index * (ITEM + GAP) + TILE_TOP}px)` }}
        />
      )}
      {TOOLS.map((t) => {
        const active = ready && current === t.id
        return (
          <Tooltip key={t.id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-pressed={active}
                disabled={!ready}
                aria-keyshortcuts={TOOL_SHORTCUTS[t.id].toLowerCase()}
                onClick={() => editor.setTool(t.id)}
                className="group/tool relative flex h-16 w-full flex-col items-center justify-center gap-1 outline-none disabled:pointer-events-none disabled:opacity-40"
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-[color,background-color,scale] duration-200 group-hover/tool:bg-muted group-hover/tool:text-foreground group-focus-visible/tool:ring-3 group-focus-visible/tool:ring-ring/50 group-active/tool:scale-95",
                    active && "text-selected-foreground group-hover/tool:bg-transparent group-hover/tool:text-selected-foreground"
                  )}
                >
                  <t.icon className="size-5" />
                </span>
                <span
                  className={cn(
                    "text-xs leading-4 text-muted-foreground transition-colors duration-200 group-hover/tool:text-foreground",
                    active && "font-semibold text-foreground"
                  )}
                >
                  {t.label}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {t.label}
              <Kbd>{TOOL_SHORTCUTS[t.id]}</Kbd>
            </TooltipContent>
          </Tooltip>
        )
      })}
    </nav>
  )
}

/** Floating inspector card: the active tool's name, shortcut, hint and options. */
export function Inspector() {
  const current = useEditor((s) => s.tool)
  const tool = TOOLS.find((t) => t.id === current) ?? TOOLS[0]
  const Panel = tool.panel

  return (
    <aside
      aria-label={`${tool.label} options`}
      className="flex w-72 shrink-0 flex-col overflow-hidden rounded-2xl bg-background shadow-sm ring-1 ring-foreground/5"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
            <tool.icon className="size-4" />
          </span>
          <h2 className="text-sm font-semibold">{tool.label}</h2>
        </div>
        <Kbd>{TOOL_SHORTCUTS[tool.id]}</Kbd>
      </div>
      <div
        key={tool.id}
        className="flex min-h-0 flex-1 animate-in flex-col gap-4 overflow-y-auto p-4 duration-300 fade-in-0 slide-in-from-right-2"
      >
        <Panel />
      </div>
    </aside>
  )
}
