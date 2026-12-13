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

const ITEM = 56 // px, h-14
const GAP = 8 // px, gap-2

/** Floating tool rail. A highlight slides to the active tool; options live in the inspector. */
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
          className="absolute inset-x-2 top-2 h-14 rounded-xl bg-selected shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1.2)]"
          style={{ transform: `translateY(${index * (ITEM + GAP)}px)` }}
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
                className={cn(
                  "relative flex h-14 w-full flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-muted-foreground transition-colors duration-200 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
                  active && "text-selected-foreground hover:bg-transparent hover:text-selected-foreground"
                )}
              >
                <t.icon className={cn("size-5 transition-transform duration-200", active && "scale-110")} />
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

/** Floating inspector card: the active tool's name, shortcut, hint and options. */
export function Inspector() {
  const current = useEditor((s) => s.tool)
  const tool = TOOLS.find((t) => t.id === current) ?? TOOLS[1]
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
