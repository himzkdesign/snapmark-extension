import { useState } from "react"
import { Blend, CircleFadingPlus, MonitorSmartphone, MousePointer2, Ruler, type LucideIcon } from "lucide-react"

import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "@/lib/utils"
import { TOOL_SHORTCUTS } from "../constants"
import { editor, useEditor } from "../editor"
import type { Tool } from "../types"
import { AnnotatePanel, BlurPanel, MeasurePanel, MockupPanel, SelectPanel } from "./ToolPanels"

const TOOLS: { id: Tool; label: string; title: string; icon: LucideIcon; panel: React.FC; wide?: boolean }[] = [
  { id: "select", label: "Select", title: "Select", icon: MousePointer2, panel: SelectPanel },
  { id: "annotate", label: "Annotate", title: "Annotate", icon: CircleFadingPlus, panel: AnnotatePanel },
  { id: "blur", label: "Blur", title: "Blur", icon: Blend, panel: BlurPanel },
  { id: "measure", label: "Measure", title: "Measure", icon: Ruler, panel: MeasurePanel },
  { id: "mockup", label: "Mockup", title: "Mockup", icon: MonitorSmartphone, panel: MockupPanel, wide: true },
]

/** 88px rail; each tool opens its options in a hover flyout to the right. */
export function ToolSidebar() {
  const current = useEditor((s) => s.tool)
  const [open, setOpen] = useState<Tool | null>(null)

  return (
    <nav aria-label="Tools" className="z-20 flex w-22 shrink-0 flex-col gap-2 border-r bg-background p-2">
      {TOOLS.map((t) => {
        const active = current === t.id
        const Panel = t.panel
        return (
          <HoverCard
            key={t.id}
            open={open === t.id}
            onOpenChange={(o) => setOpen((prev) => (o ? t.id : prev === t.id ? null : prev))}
            openDelay={0}
            closeDelay={150}
          >
            <HoverCardTrigger asChild>
              <button
                type="button"
                aria-pressed={active}
                aria-keyshortcuts={TOOL_SHORTCUTS[t.id].toLowerCase()}
                onClick={() => editor.setTool(t.id)}
                className={cn(
                  "flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-xl border border-transparent p-2 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                  active &&
                    "border-selected-border bg-selected text-selected-foreground hover:bg-selected hover:text-selected-foreground"
                )}
              >
                <t.icon className="size-5" />
                {t.label}
              </button>
            </HoverCardTrigger>
            <HoverCardContent
              side="right"
              align="start"
              sideOffset={16}
              collisionPadding={16}
              className={cn(
                "flex max-h-[calc(100vh-96px)] flex-col gap-4 overflow-y-auto p-4",
                t.wide ? "w-80" : "w-64"
              )}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{t.title}</p>
                <Kbd>{TOOL_SHORTCUTS[t.id]}</Kbd>
              </div>
              <Panel />
            </HoverCardContent>
          </HoverCard>
        )
      })}
    </nav>
  )
}
