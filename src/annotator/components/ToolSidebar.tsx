import { Blend, CircleFadingPlus, Hand, MonitorSmartphone, Ruler, type LucideIcon } from "lucide-react"

import { Kbd } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { TOOL_SHORTCUTS } from "../constants"
import { editor, useEditor } from "../editor"
import type { Tool } from "../types"
import { AnnotatePanel, BlurPanel, HandPanel, MeasurePanel, MockupPanel } from "./ToolPanels"

export const TOOLS: { id: Tool; label: string; icon: LucideIcon; panel: React.FC }[] = [
  { id: "hand", label: "Hand", icon: Hand, panel: HandPanel },
  { id: "annotate", label: "Annotate", icon: CircleFadingPlus, panel: AnnotatePanel },
  { id: "blur", label: "Blur", icon: Blend, panel: BlurPanel },
  { id: "measure", label: "Measure", icon: Ruler, panel: MeasurePanel },
  { id: "mockup", label: "Mockup", icon: MonitorSmartphone, panel: MockupPanel },
]

/** 88px tool rail. The active tool's options live in the inspector on the right. */
export function ToolSidebar() {
  const current = useEditor((s) => s.tool)
  const ready = useEditor((s) => s.status === "ready")

  return (
    <nav aria-label="Tools" className="z-20 flex w-22 shrink-0 flex-col gap-2 border-r bg-background p-2">
      {TOOLS.map((t) => {
        const active = current === t.id
        return (
          <Tooltip key={t.id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-pressed={active}
                disabled={!ready}
                aria-keyshortcuts={TOOL_SHORTCUTS[t.id].toLowerCase()}
                onClick={() => editor.setTool(t.id)}
                className={cn(
                  "flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-xl border border-transparent p-2 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
                  active &&
                    "border-selected-border bg-selected text-selected-foreground hover:bg-selected hover:text-selected-foreground"
                )}
              >
                <t.icon className="size-5" />
                {t.label}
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

/** Right-hand panel: the active tool's name, shortcut, hint and options. */
export function Inspector() {
  const current = useEditor((s) => s.tool)
  const tool = TOOLS.find((t) => t.id === current) ?? TOOLS[1]
  const Panel = tool.panel

  return (
    <aside aria-label={`${tool.label} options`} className="flex w-72 shrink-0 flex-col border-l bg-background">
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2">
          <tool.icon className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">{tool.label}</h2>
        </div>
        <Kbd>{TOOL_SHORTCUTS[tool.id]}</Kbd>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <Panel />
      </div>
    </aside>
  )
}
